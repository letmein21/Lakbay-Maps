package app.organicmaps;

import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;
import androidx.appcompat.view.ContextThemeWrapper;
import androidx.core.content.FileProvider;
import androidx.documentfile.provider.DocumentFile;
import app.organicmaps.sdk.Framework;
import app.organicmaps.sdk.bookmarks.data.BookmarkManager;
import app.organicmaps.sdk.location.TrackRecorder;
import app.organicmaps.util.ThemeSwitcher;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.UUID;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import com.google.android.material.color.MaterialColors;
import org.json.JSONObject;

public final class RideSummaryActivity extends AppCompatActivity implements ThemeSwitcher.AppliesThemeInPlace
{
  private static final String PAGE = "file:///android_asset/ride/index.html";
  private WebView browser;
  // Read on the UI thread in onCreate; the page asks for it from the JavaBridge thread.
  private volatile boolean darkTheme;
  private final ExecutorService mapReader = Executors.newSingleThreadExecutor();
  private volatile int mapGeneration;
  private volatile int rideGeneration;
  private final OnBackPressedCallback rideOptionsBack = new OnBackPressedCallback(false) {
    @Override public void handleOnBackPressed()
    {
      setEnabled(false);
      int generation = rideGeneration;
      browser.evaluateJavascript("typeof window.dismissRideOptions === 'function' && window.dismissRideOptions()", result -> {
        if (!"true".equals(result) && generation == rideGeneration && !isEnabled() && !isFinishing() && !isDestroyed())
          getOnBackPressedDispatcher().onBackPressed();
      });
    }
  };
  private TextToSpeech speech;
  private boolean voiceReady;
  private File pending;
  // Kept in the saved state too, so a recreated screen reads the same saved track.
  private long trackId = -1;
  // The ride is read only once both the page has loaded and the saved tracks are in memory;
  // either can finish first. These flags are only touched on the UI thread.
  private boolean pageWaitingForRide;
  private boolean waitingForBookmarks;
  private boolean listeningForBookmarks;
  private final BookmarkManager.BookmarksLoadingListener bookmarksLoaded = new BookmarkManager.BookmarksLoadingListener() {
    @Override public void onBookmarksLoadingFinished()
    {
      // Later imports also report "finished"; only the first one after onCreate matters here.
      // The listener is removed in onDestroy, not here, because BookmarkManager is iterating its list.
      if (!waitingForBookmarks) return;
      waitingForBookmarks = false;
      requestRide();
    }
  };
  private final ActivityResultLauncher<String> save = registerForActivityResult(
      new ActivityResultContracts.CreateDocument("image/png"), this::savePicture);

  private final ActivityResultLauncher<Uri> saveFolder = registerForActivityResult(
      new ActivityResultContracts.OpenDocumentTree(), this::savePictures);

  public static void open(Context context, long trackId)
  {
    context.startActivity(new Intent(context, RideSummaryActivity.class).putExtra("track", trackId));
  }

  @Override
  protected void onCreate(Bundle state)
  {
    super.onCreate(state);
    if (!MwmApplication.from(this).getOrganicMaps().arePlatformAndCoreInitialized())
    {
      // Android restored this screen after killing the process, so the map engine and saved tracks
      // do not exist yet. Like BaseMwmFragmentActivity, let the splash screen start the core (it then
      // opens the map) instead of calling into native code that is not ready.
      if (state != null && state.getString("pending") != null)
        discard(new File(getCacheDir(), state.getString("pending")));  // Its save can no longer finish.
      startActivity(new Intent(this, SplashActivity.class));
      finish();
      return;
    }
    if (state != null && state.getString("pending") != null)
      pending = new File(getCacheDir(), state.getString("pending"));
    trackId = state != null ? state.getLong("track", getIntent().getLongExtra("track", -1))
                            : getIntent().getLongExtra("track", -1);
    // Right after a cold start the core may still be reading the bookmark files in the background;
    // asking for the track before that finishes would wrongly show "no ride".
    if (BookmarkManager.INSTANCE.isAsyncBookmarksLoadingInProgress())
    {
      waitingForBookmarks = true;
      listeningForBookmarks = true;
      BookmarkManager.INSTANCE.addLoadingListener(bookmarksLoaded);
    }
    darkTheme = isNight(getResources().getConfiguration());
    LinearLayout layout = new LinearLayout(this);
    layout.setOrientation(LinearLayout.VERTICAL);
    browser = new WebView(this);
    applyWindowTheme();
    browser.getSettings().setBlockNetworkLoads(true);
    browser.getSettings().setAllowFileAccess(false);
    browser.getSettings().setAllowContentAccess(false);
    browser.getSettings().setJavaScriptEnabled(true);
    getOnBackPressedDispatcher().addCallback(this, rideOptionsBack);
    browser.addJavascriptInterface(new Actions(), "Ride");
    browser.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView view, String url) { return true; }
      @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) { return true; }
      @Override public void onPageStarted(WebView view, String url, Bitmap icon)
      {
        rideOptionsBack.setEnabled(false);
        pageWaitingForRide = false;
        ++rideGeneration;
        ++mapGeneration;
      }

      @Override public void onPageFinished(WebView view, String url)
      {
        if (!PAGE.equals(url)) return;
        // theme.js read the theme before the page finished loading; catch a change made since then.
        view.evaluateJavascript("setRideTheme(" + darkTheme + ")", null);
        pageWaitingForRide = true;
        requestRide();
      }
    });
    layout.addView(browser, new LinearLayout.LayoutParams(-1, 0, 1));
    setContentView(layout);
    browser.loadUrl(PAGE);
    speech = new TextToSpeech(this, status -> {
      if (status != TextToSpeech.SUCCESS || speech == null) return;
      Set<Voice> voices = speech.getVoices();
      if (voices == null) return;
      for (Voice voice : voices)
      {
        if (voice.isNetworkConnectionRequired() || !Locale.ENGLISH.getLanguage().equals(voice.getLocale().getLanguage())
            || (voice.getFeatures() != null && voice.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)))
          continue;
        if (speech.setVoice(voice) == TextToSpeech.SUCCESS) { voiceReady = true; break; }
      }
    });
  }

  // Runs on the UI thread from onPageFinished and from the bookmarks-loaded callback; the second
  // of the two to arrive sends the ride to the page.
  private void requestRide()
  {
    if (!pageWaitingForRide || waitingForBookmarks || isFinishing() || isDestroyed()) return;
    pageWaitingForRide = false;
    WebView view = browser;
    int generation = ++rideGeneration;
    double[] points = TrackRecorder.nativeRideSamples(trackId);
    if (points == null || points.length < 4)
    {
      view.evaluateJavascript("showRide([], {})", null);
      return;
    }
    // A nonempty sample snapshot confirms the saved track exists on this same UI turn.
    String title = BookmarkManager.INSTANCE.getTrack(trackId).getName();
    new Thread(() -> loadRide(view, points, generation, title), "ride-summary").start();
  }

  private void loadRide(WebView view, double[] points, int generation, String title)
  {
    if (generation != rideGeneration) return;
    // The GPS trace, timing and laps are available before either optional address lookup.
    postRideUpdate(view, generation, "showRide(" + Arrays.toString(points) + ", {}," + JSONObject.quote(title) + ")");
    int first = -1, last = -1;
    for (int i = 0; i + 3 < points.length; i += 4)
    {
      if (!(Math.abs(points[i]) <= 90 && Math.abs(points[i + 1]) <= 180)) continue;
      if (first == -1) first = i;
      last = i;
    }
    if (first == -1 || generation != rideGeneration) return;
    String start = offlineAddress(points[first], points[first + 1]);
    if (generation != rideGeneration) return;
    String end = points[first] == points[last] && points[first + 1] == points[last + 1]
        ? start : offlineAddress(points[last], points[last + 1]);
    if (!start.isEmpty() || !end.isEmpty())
      postRideUpdate(view, generation, "window.showRidePlaces({start:" + JSONObject.quote(start)
          + ",end:" + JSONObject.quote(end) + "})");
  }

  private void postRideUpdate(WebView view, int generation, String script)
  {
    runOnUiThread(() -> {
      if (generation == rideGeneration && !isFinishing() && !isDestroyed() && PAGE.equals(view.getUrl()))
        view.evaluateJavascript(script, null);
    });
  }

  private static String offlineAddress(double lat, double lon)
  {
    try
    {
      String address = Framework.nativeGetAddress(lat, lon);
      return address == null ? "" : address;
    }
    catch (RuntimeException e)
    {
      return "";
    }
  }

  // AppCompat applies Lakbay's Light, Dark or System choice to this activity's configuration.
  private static boolean isNight(Configuration config)
  {
    return (config.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
  }

  private void applyWindowTheme()
  {
    // Matches the page background so the WebView doesn't flash before the stylesheet loads.
    browser.setBackgroundColor(darkTheme ? 0xFF0C0C0F : 0xFFE4E4E7);
  }

  @Override
  public void onConfigurationChanged(Configuration newConfig)
  {
    super.onConfigurationChanged(newConfig);
    // newConfig is the raw system configuration. Before API 31, Lakbay's Light or Dark choice exists
    // only as AppCompat's override, which getResources() reflects after super.onConfigurationChanged().
    final Configuration effective = getResources().getConfiguration();
    final boolean dark = isNight(effective);
    if (dark == darkTheme || browser == null)
      return;
    darkTheme = dark;
    applyWindowTheme();
    // The window keeps the status bar colour resolved at creation, so resolve it for the new mode.
    final Context themed = new ContextThemeWrapper(createConfigurationContext(effective), R.style.MwmTheme);
    getWindow().setStatusBarColor(MaterialColors.getColor(themed, androidx.appcompat.R.attr.colorPrimary, getWindow().getStatusBarColor()));
    browser.evaluateJavascript("typeof setRideTheme === 'function' && setRideTheme(" + dark + ")", null);
  }

  private void message(String text) { Toast.makeText(this, text, Toast.LENGTH_LONG).show(); }

  private class Actions
  {
    @JavascriptInterface public boolean isDarkTheme()
    {
      return darkTheme;
    }

    @JavascriptInterface public void setRideOptionsOpen(boolean open)
    {
      int generation = rideGeneration;
      runOnUiThread(() -> {
        if (generation == rideGeneration && !isFinishing() && !isDestroyed() && PAGE.equals(browser.getUrl()))
          rideOptionsBack.setEnabled(open);
      });
    }

    @JavascriptInterface public void close()
    {
      runOnUiThread(RideSummaryActivity.this::finish);
    }

    @JavascriptInterface public void requestMap(double west, double south, double east, double north, int token)
    {
      runOnUiThread(() -> {
        if (isFinishing() || isDestroyed()) return;
        int generation = ++mapGeneration;
        mapReader.execute(() -> {
          if (mapGeneration != generation) return;
          String payload = null;
          try
          {
            payload = TrackRecorder.nativeRideMap(west, south, east, north, token);
          }
          catch (RuntimeException e)
          {
            // The recorded GPS route can still be displayed and exported without map details.
          }
          String result = payload != null ? payload : "{token:" + token + ",coverage:'none',features:[]}";
          runOnUiThread(() -> {
            if (mapGeneration == generation && !isFinishing() && !isDestroyed() && PAGE.equals(browser.getUrl()))
              browser.evaluateJavascript("window.showRideMap(" + result + ")", null);
          });
        });
      });
    }

    @JavascriptInterface public void openMap()
    {
      runOnUiThread(() -> {
        if (isFinishing() || isDestroyed()) return;
        long id = trackId;
        double[] points = TrackRecorder.nativeRideSamples(id);
        if (points == null || points.length < 4)
        {
          message("This ride is no longer available.");
          return;
        }
        Intent map = new Intent(RideSummaryActivity.this, MwmActivity.class)
                         .putExtra(MwmActivity.EXTRA_TRACK_ID, id)
                         .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP);
        startActivity(map);
      });
    }

    @JavascriptInterface public void read(String recap)
    {
      runOnUiThread(() -> {
        if (!voiceReady || speech == null) { message("An installed offline English voice is needed for the recap."); return; }
        if (speech.speak(recap, TextToSpeech.QUEUE_FLUSH, null, "ride") == TextToSpeech.ERROR)
          message("The offline voice could not read this ride.");
      });
    }

    private File staging;
    private int nextPage;

    @JavascriptInterface public void cancelPictures()
    {
      discard(staging);
      staging = null;
    }

    @JavascriptInterface public boolean picturePage(String action, int page, int count, String png)
    {
      if ((!action.equals("save") && !action.equals("share")) || page < 0 || page >= count)
        return false;
      try
      {
        if (page == 0)
        {
          cancelPictures();
          staging = new File(getCacheDir(), "Lakbay-ride-" + UUID.randomUUID());
          if (!staging.mkdir()) throw new IOException();
          nextPage = 0;
        }
        if (staging == null || page != nextPage) return false;
        String name = count == 1 ? "Lakbay-ride.png" : String.format(Locale.ROOT, "Lakbay-ride-%06d.png", page + 1);
        try (FileOutputStream out = new FileOutputStream(new File(staging, name)))
        {
          out.write(Base64.decode(png, Base64.DEFAULT));
        }
        if (++nextPage == count)
        {
          File ready = staging;
          staging = null;
          runOnUiThread(() -> deliver(action, ready, count));
        }
        return true;
      }
      catch (IOException | IllegalArgumentException e) { cancelPictures(); return false; }
    }
  }

  private static void discard(File dir)
  {
    if (dir == null) return;
    File[] files = dir.listFiles();
    if (files != null) for (File file : files) file.delete();
    dir.delete();
  }

  private void deliver(String action, File dir, int count)
  {
    if (isFinishing() || isDestroyed() || pending != null) { discard(dir); return; }
    try
    {
      if (action.equals("save"))
      {
        pending = dir;
        if (count == 1) save.launch("Lakbay-ride.png");
        else saveFolder.launch(null);
        return;
      }
      File[] files = dir.listFiles();
      if (files == null || files.length != count) throw new IOException();
      Arrays.sort(files);
      ArrayList<Uri> pages = new ArrayList<>(count);
      for (File file : files)
        pages.add(FileProvider.getUriForFile(this, BuildConfig.FILE_PROVIDER_AUTHORITY, file));
      ClipData clip = ClipData.newRawUri("Ride summary", pages.get(0));
      for (int i = 1; i < count; ++i) clip.addItem(new ClipData.Item(pages.get(i)));
      Intent send = new Intent(count == 1 ? Intent.ACTION_SEND : Intent.ACTION_SEND_MULTIPLE).setType("image/png");
      if (count == 1) send.putExtra(Intent.EXTRA_STREAM, pages.get(0));
      else send.putParcelableArrayListExtra(Intent.EXTRA_STREAM, pages);
      send.setClipData(clip);
      send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      startActivity(Intent.createChooser(send, null));
    }
    catch (IOException | RuntimeException e)
    {
      pending = null;
      discard(dir);
      message("Could not open the image destination. Try saving the pictures.");
    }
  }

  private void copyImage(File image, Uri destination) throws IOException
  {
    try (FileInputStream in = new FileInputStream(image);
         OutputStream out = getContentResolver().openOutputStream(destination, "wt"))
    {
      if (out == null) throw new IOException();
      byte[] buffer = new byte[32768];
      int n;
      while ((n = in.read(buffer)) != -1) out.write(buffer, 0, n);
    }
  }

  private void savePicture(Uri destination)
  {
    File dir = pending;
    pending = null;
    if (dir == null) return;
    if (destination == null) { discard(dir); return; }
    // A cloud document provider can take seconds to accept the image, so copy it off the UI thread
    // like savePictures() does and post only the result message back.
    new Thread(() -> {
      try
      {
        copyImage(new File(dir, "Lakbay-ride.png"), destination);
        runOnUiThread(() -> message("Ride picture saved."));
      }
      catch (IOException | RuntimeException e) { runOnUiThread(() -> message("Could not save the ride picture.")); }
      finally { discard(dir); }
    }, "save-ride-picture").start();
  }

  private void savePictures(Uri destination)
  {
    File dir = pending;
    pending = null;
    if (dir == null) return;
    if (destination == null) { discard(dir); return; }
    new Thread(() -> {
      ArrayList<DocumentFile> created = new ArrayList<>();
      try
      {
        DocumentFile folder = DocumentFile.fromTreeUri(this, destination);
        File[] files = dir.listFiles();
        if (folder == null || files == null || files.length == 0) throw new IOException();
        Arrays.sort(files);
        for (File file : files)
        {
          DocumentFile page = folder.createFile("image/png", file.getName());
          if (page == null) throw new IOException();
          created.add(page);
          copyImage(file, page.getUri());
        }
        runOnUiThread(() -> message("Saved " + files.length + " ride pictures."));
      }
      catch (IOException | RuntimeException e)
      {
        for (DocumentFile page : created) page.delete();
        runOnUiThread(() -> message("Could not save all ride pictures."));
      }
      finally { discard(dir); }
    }, "save-ride-pictures").start();
  }

  @Override protected void onSaveInstanceState(Bundle state)
  {
    super.onSaveInstanceState(state);
    if (pending != null) state.putString("pending", pending.getName());
    state.putLong("track", trackId);
  }

  @Override protected void onStop()
  {
    if (speech != null) speech.stop();
    super.onStop();
  }

  @Override protected void onDestroy()
  {
    if (speech != null) { speech.shutdown(); speech = null; }
    ++rideGeneration;
    ++mapGeneration;
    mapReader.shutdownNow();
    if (listeningForBookmarks) BookmarkManager.INSTANCE.removeLoadingListener(bookmarksLoaded);
    // browser is null when onCreate handed a cold restore to the splash screen.
    if (browser != null)
    {
      browser.removeJavascriptInterface("Ride");
      ((LinearLayout) browser.getParent()).removeView(browser);
      browser.destroy();
    }
    super.onDestroy();
  }
}

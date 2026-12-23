package app.organicmaps.maplayer;

import android.app.Activity;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import app.organicmaps.R;
import app.organicmaps.sdk.Framework;
import app.organicmaps.sdk.downloader.MapManager;

public class PhilippineConditionsActivity extends Activity
{
  private static final String PAGE = "https://appassets.androidplatform.net/conditions";
  private WebView browser;

  @Override
  protected void onCreate(Bundle state)
  {
    super.onCreate(state);
    LinearLayout layout = new LinearLayout(this);
    layout.setOrientation(LinearLayout.VERTICAL);
    Button close = new Button(this);
    close.setText(R.string.close);
    close.setOnClickListener(v -> finish());
    layout.addView(close);
    browser = new WebView(this);
    browser.getSettings().setJavaScriptEnabled(true);
    browser.getSettings().setDomStorageEnabled(true);
    browser.getSettings().setAllowFileAccess(false);
    browser.getSettings().setAllowContentAccess(false);
    browser.setWebViewClient(new WebViewClient() {
      @Override
      public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request)
      {
        if (request.getUrl().buildUpon().clearQuery().build().toString().equals(PAGE))
          return new WebResourceResponse("text/html", "UTF-8", getResources().openRawResource(R.raw.philippine_conditions));
        return null;
      }

      @Override
      public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request)
      {
        if (request.isForMainFrame() && request.getUrl().toString().equals("https://open-meteo.com/"))
        {
          android.content.Intent link = new android.content.Intent(android.content.Intent.ACTION_VIEW, request.getUrl());
          try { startActivity(link); } catch (android.content.ActivityNotFoundException ignored) {}
        }
        return request.isForMainFrame() || !"https".equals(request.getUrl().getScheme());
      }
    });
    layout.addView(browser, new LinearLayout.LayoutParams(-1, 0, 1));
    setContentView(layout);
    Uri.Builder uri = Uri.parse(PAGE).buildUpon();
    if (state == null)
    {
      double[] center = Framework.nativeGetScreenRectCenter();
      String region = MapManager.nativeFindCountry(center[0], center[1]);
      if (region != null && (region.equals("Philippines") || region.startsWith("Philippines_")))
        uri.appendQueryParameter("lat", Double.toString(center[0])).appendQueryParameter("lon", Double.toString(center[1]));
    }
    browser.loadUrl(state == null ? uri.build().toString() : state.getString("page", PAGE));
  }

  @Override
  protected void onSaveInstanceState(Bundle out)
  {
    super.onSaveInstanceState(out);
    out.putString("page", browser.getUrl());
  }

  @Override
  protected void onDestroy()
  {
    ((LinearLayout) browser.getParent()).removeView(browser);
    browser.destroy();
    super.onDestroy();
  }
}


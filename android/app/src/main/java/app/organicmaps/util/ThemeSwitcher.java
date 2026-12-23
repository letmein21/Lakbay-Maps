package app.organicmaps.util;

import android.app.Activity;
import android.app.UiModeManager;
import android.content.Context;
import android.content.res.Configuration;
import android.content.res.Resources;
import android.location.Location;
import android.os.Build;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatDelegate;
import app.organicmaps.MwmApplication;
import app.organicmaps.downloader.DownloaderStatusIcon;
import app.organicmaps.sdk.Framework;
import app.organicmaps.sdk.MapAppearance;
import app.organicmaps.sdk.routing.RoutingController;
import app.organicmaps.sdk.util.Config;
import app.organicmaps.sdk.util.concurrency.UiThread;
import java.util.Calendar;

public enum ThemeSwitcher
{
  INSTANCE;

  /**
   * Implemented by activities that declare uiMode in configChanges and restyle themselves in
   * onConfigurationChanged(), so a theme switch doesn't recreate them and lose their state.
   */
  public interface AppliesThemeInPlace {}

  private static final long CHECK_INTERVAL_MS = 30 * 60 * 1000;

  private final Runnable mAutoThemeChecker = new Runnable() {
    @Override
    public void run()
    {
      boolean navAuto = RoutingController.get().isNavigating() && ThemeUtils.isNavAutoTheme();
      // Cancel old checker
      UiThread.cancelDelayedTasks(mAutoThemeChecker);

      String theme;
      if (navAuto || ThemeUtils.isAutoTheme())
      {
        UiThread.runLater(mAutoThemeChecker, CHECK_INTERVAL_MS);
        theme = calcAutoTheme();
      }
      else
      {
        // Happens when exiting the Navigation mode. Should restore the light.
        theme = Config.UiTheme.DEFAULT;
      }

      setTheme(theme);
    }
  };

  @SuppressWarnings("NotNullFieldNotInitialized")
  @NonNull
  private Context mContext;

  private boolean mInitialized;

  public void initialize(@NonNull Context context)
  {
    mContext = context;
    mInitialized = true;
  }

  /**
   * Changes the UI theme of application and the map style if necessary.
   *
   * @param isRendererActive Indicates whether OpenGL renderer is active or not. Must be
   *                         <code>true</code> only if the map is rendered and visible on the screen
   *                         at this moment, otherwise <code>false</code>.
   */
  @androidx.annotation.UiThread
  public void restart(boolean isRendererActive)
  {
    String theme = Config.UiTheme.getUiThemeSettings();
    if (ThemeUtils.isAutoTheme() || ThemeUtils.isNavAutoTheme())
    {
      mAutoThemeChecker.run();
      return;
    }

    UiThread.cancelDelayedTasks(mAutoThemeChecker);
    if (Config.UiTheme.isSystem(theme))
    {
      followSystem(Resources.getSystem().getConfiguration());
      return;
    }
    setTheme(theme);
  }

  private void followSystem(@NonNull Configuration config)
  {
    final boolean night = (config.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    setTheme(night ? Config.UiTheme.NIGHT : Config.UiTheme.DEFAULT, true);
  }

  /**
   * Re-evaluates the System appearance after Android's dark theme changes. Switching to System from
   * Dark or Light first reads the process configuration while the per-app override is still being
   * cleared; the configuration change that follows corrects it here.
   *
   * @param newConfig the application configuration, which AppCompat's per-activity night mode
   *                  doesn't modify.
   */
  @androidx.annotation.UiThread
  public void onApplicationConfigurationChanged(@NonNull Configuration newConfig)
  {
    // The application can receive configuration changes before the core finishes loading.
    if (!mInitialized || !Config.UiTheme.isSystem(Config.UiTheme.getUiThemeSettings()))
      return;
    followSystem(newConfig);
  }

  private void setTheme(@NonNull String theme)
  {
    setTheme(theme, false);
  }

  private void setTheme(@NonNull String theme, boolean followSystem)
  {
    UiModeManager uiModeManager = (UiModeManager) mContext.getSystemService(Context.UI_MODE_SERVICE);
    String oldTheme = Config.UiTheme.getCurrent();

    MapAppearance mapAppearance;
    if (followSystem)
    {
      // MODE_NIGHT_AUTO removes the app's per-app night mode override so Android's own setting applies.
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S)
        uiModeManager.setApplicationNightMode(UiModeManager.MODE_NIGHT_AUTO);
      AppCompatDelegate.setDefaultNightMode(AppCompatDelegate.MODE_NIGHT_FOLLOW_SYSTEM);

      mapAppearance = Config.UiTheme.isNight(theme) ? MapAppearance.Dark : MapAppearance.Light;
    }
    else if (Config.UiTheme.isNight(theme))
    {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S)
        uiModeManager.setApplicationNightMode(UiModeManager.MODE_NIGHT_YES);
      AppCompatDelegate.setDefaultNightMode(AppCompatDelegate.MODE_NIGHT_YES);

      mapAppearance = MapAppearance.Dark;
    }
    else
    {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S)
        uiModeManager.setApplicationNightMode(UiModeManager.MODE_NIGHT_NO);
      AppCompatDelegate.setDefaultNightMode(AppCompatDelegate.MODE_NIGHT_NO);

      mapAppearance = MapAppearance.Light;
    }

    final boolean useVehicleStyle = RoutingController.get().isVehicleNavigation()
                                    || MwmApplication.from(mContext).getDisplayManager().isCarDisplayUsed();
    Framework.nativeSwitchToUsingVehicleStyle(useVehicleStyle);

    if (!theme.equals(oldTheme))
    {
      Config.UiTheme.setCurrent(theme);
      DownloaderStatusIcon.clearCache();

      final Activity a = MwmApplication.from(mContext).getTopActivity();
      if (a != null && !a.isFinishing() && !(a instanceof AppliesThemeInPlace))
        a.recreate();
    }
    else
    {
      // If the UI theme is not changed we just need to change the map style if needed.
      final MapAppearance currentMapAppearance = MapAppearance.get();
      if (currentMapAppearance == mapAppearance)
        return;
      SetMapAppearance(mapAppearance);
    }
  }

  private void SetMapAppearance(MapAppearance mapAppearance)
  {
    // Because of the distinct behavior in auto theme, Android Auto employs its own mechanism for theme switching.
    // For the Android Auto theme switcher, please consult the app.organicmaps.car.util.ThemeUtils module.
    if (MwmApplication.from(mContext).getDisplayManager().isCarDisplayUsed())
      return;

    MapAppearance.set(mapAppearance);
  }

  /**
   * Determine light/dark theme based on time and location,
   * or fall back to time-based (06:00-18:00) when there's no location fix
   *
   * @return theme_light/dark string
   */
  @NonNull
  private String calcAutoTheme()
  {
    final Location last = MwmApplication.from(mContext).getLocationHelper().getSavedLocation();
    boolean day;

    if (last != null)
    {
      long currentTime = System.currentTimeMillis() / 1000;
      day = Framework.nativeIsDayTime(currentTime, last.getLatitude(), last.getLongitude());
    }
    else
    {
      int currentHour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
      day = (currentHour < 18 && currentHour > 6);
    }

    return (day ? Config.UiTheme.DEFAULT : Config.UiTheme.NIGHT);
  }
}

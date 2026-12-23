package app.organicmaps.routing;

import android.content.Context;
import android.location.Location;
import android.os.SystemClock;
import android.text.format.DateFormat;
import android.util.Pair;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import app.organicmaps.R;
import app.organicmaps.sdk.routing.RoutingInfo;
import app.organicmaps.sdk.settings.UnitLocale;
import app.organicmaps.sdk.sound.TtsPlayer;
import app.organicmaps.sdk.util.Config;
import app.organicmaps.sdk.util.Distance;
import app.organicmaps.sdk.util.StringUtils;
import java.util.Date;

/**
 * Trip pace: when the driver would arrive at a steady speed they choose, and a spoken trip status
 * (arrival time, distance left, current speed) on request or at a set interval. The pace is an estimate
 * along the remaining route distance; it never replaces the route's own arrival time.
 */
public final class TripPace
{
  private static final double MPH_PER_MPS = 2.2369363;
  private static final double KMH_PER_MPS = 3.6;
  // Don't talk over a turn instruction that is about to play.
  private static final double QUIET_BEFORE_TURN_METERS = 300;

  // Elapsed realtime of the last automatic trip status; 0 until navigation has run for one interval.
  private static long sLastStatusAt;

  private TripPace() {}

  public static boolean isPaceSet()
  {
    return Config.getTripPaceMillimetersPerSecond() > 0;
  }

  public static double getPaceMps()
  {
    return Config.getTripPaceMillimetersPerSecond() / 1000.0;
  }

  public static void setPaceMps(double metersPerSecond)
  {
    Config.setTripPaceMillimetersPerSecond((int) Math.round(Math.max(0, metersPerSecond) * 1000));
  }

  public static boolean isImperial()
  {
    return UnitLocale.getUnits() == UnitLocale.UNITS_FOOT;
  }

  /** Speed in the user's units (km/h or mph). */
  public static double toDisplaySpeed(double metersPerSecond)
  {
    return metersPerSecond * (isImperial() ? MPH_PER_MPS : KMH_PER_MPS);
  }

  public static double fromDisplaySpeed(double displaySpeed)
  {
    return displaySpeed / (isImperial() ? MPH_PER_MPS : KMH_PER_MPS);
  }

  /** For example "50 km/h". */
  @NonNull
  public static String formatSpeed(double metersPerSecond)
  {
    final Pair<String, String> speed = StringUtils.nativeFormatSpeedAndUnits(metersPerSecond);
    return speed.first + " " + speed.second;
  }

  static double toMeters(@NonNull Distance distance)
  {
    return switch (distance.mUnits)
    {
      case Meters -> distance.mDistance;
      case Kilometers -> distance.mDistance * 1000;
      case Feet -> distance.mDistance * 0.3048;
      case Miles -> distance.mDistance * 1609.344;
    };
  }

  /** Seconds to the destination at the pace, or -1 when the pace is off. */
  static long paceSecondsLeft(@NonNull RoutingInfo info)
  {
    if (!isPaceSet())
      return -1;
    return Math.round(toMeters(info.distToTarget) / getPaceMps());
  }

  /** For example "At 50 km/h: arrive 3:52 PM, 1 h 12 min left", or null when the pace is off. */
  @Nullable
  public static String describePace(@NonNull Context context, @NonNull RoutingInfo info)
  {
    final long seconds = paceSecondsLeft(info);
    if (seconds < 0)
      return null;
    String line = context.getString(R.string.trip_pace_line, formatSpeed(getPaceMps()), clockTime(context, seconds),
                                    formatDuration(context, seconds));
    if (info.speedLimitMps > 0 && getPaceMps() > info.speedLimitMps + 0.1)
      line += " · " + context.getString(R.string.trip_pace_above_limit, formatSpeed(info.speedLimitMps));
    return line;
  }

  /** Speaks the trip status now. Returns false when voice instructions are off. */
  public static boolean speakStatus(@NonNull Context context, @NonNull RoutingInfo info, @Nullable Location location)
  {
    if (!TtsPlayer.isEnabled() || !TtsPlayer.isReady())
      return false;

    final StringBuilder text = new StringBuilder(context.getString(
        R.string.trip_status_text, clockTime(context, info.totalTimeInSeconds), info.distToTarget.toString(context)));
    if (location != null && location.hasSpeed())
      text.append(' ').append(context.getString(R.string.trip_status_speed, formatSpeed(location.getSpeed())));
    final long paceSeconds = paceSecondsLeft(info);
    if (paceSeconds >= 0)
      text.append(' ').append(
          context.getString(R.string.trip_status_pace, formatSpeed(getPaceMps()), clockTime(context, paceSeconds)));
    TtsPlayer.INSTANCE.speak(text.toString());
    return true;
  }

  /** Called on every navigation location update; speaks the trip status at the chosen interval. */
  public static void onNavigationUpdate(@NonNull Context context, @NonNull RoutingInfo info, @Nullable Location location)
  {
    final int minutes = Config.getTripStatusMinutes();
    final long now = SystemClock.elapsedRealtime();
    if (minutes <= 0 || sLastStatusAt == 0)
    {
      sLastStatusAt = now;
      return;
    }
    if (now - sLastStatusAt < minutes * 60_000L)
      return;
    if (info.routingSessionState != RoutingInfo.RoutingSessionState.OnRoute
        || toMeters(info.distToTurn) < QUIET_BEFORE_TURN_METERS)
      return;

    sLastStatusAt = now;
    speakStatus(context, info, location);
  }

  /** The next navigation starts its interval afresh. */
  public static void onNavigationStopped()
  {
    sLastStatusAt = 0;
  }

  @NonNull
  private static String clockTime(@NonNull Context context, long secondsFromNow)
  {
    return DateFormat.getTimeFormat(context).format(new Date(System.currentTimeMillis() + secondsFromNow * 1000));
  }

  @NonNull
  static String formatDuration(@NonNull Context context, long seconds)
  {
    final long totalMinutes = Math.max(1, Math.round(seconds / 60.0));
    final long hours = totalMinutes / 60;
    final long minutes = totalMinutes % 60;
    final String min = context.getString(R.string.minute);
    if (hours == 0)
      return minutes + " " + min;
    return hours + " " + context.getString(R.string.hour) + " " + minutes + " " + min;
  }
}

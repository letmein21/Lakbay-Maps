package app.organicmaps.routing;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import app.organicmaps.R;
import app.organicmaps.sdk.Framework;
import app.organicmaps.sdk.Router;
import app.organicmaps.sdk.routing.RouteMarkData;
import app.organicmaps.sdk.routing.RouteMarkType;
import app.organicmaps.sdk.routing.RoutingController;
import app.organicmaps.util.Utils;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

/**
 * Opens the current route's points in Google Maps, which shows live traffic. Lakbay's own route is
 * unchanged: Google Maps only previews its directions, it doesn't start navigation.
 */
public final class GoogleMapsTraffic
{
  private static final String GOOGLE_MAPS_PACKAGE = "com.google.android.apps.maps";
  // Google Maps on phones accepts only a few stops in a directions link; later stops are left out.
  private static final int MAX_STOPS = 3;

  private GoogleMapsTraffic() {}

  /** Traffic only matters for the road vehicle modes. */
  public static boolean isAvailable()
  {
    final Router router = RoutingController.get().getLastRouterType();
    return (router == Router.Vehicle || router == Router.Motorcycle) && RoutingController.get().isBuilt();
  }

  public static void open(@NonNull Context context)
  {
    final Uri uri = buildDirectionsUri(Framework.nativeGetRoutePoints());
    if (uri == null)
      return;

    final Intent intent = new Intent(Intent.ACTION_VIEW, uri).setPackage(GOOGLE_MAPS_PACKAGE);
    intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    try
    {
      context.startActivity(intent);
    }
    catch (ActivityNotFoundException e)
    {
      // Google Maps isn't installed: the same link opens Google Maps in a browser.
      Utils.openUri(context, uri, R.string.traffic_in_google_maps_unavailable);
    }
  }

  /**
   * Builds a Google Maps directions link (https://developers.google.com/maps/documentation/urls/get-started).
   * A start at "My position" is left out, so Google Maps starts from the phone's current location.
   */
  @Nullable
  static Uri buildDirectionsUri(@NonNull RouteMarkData[] points)
  {
    RouteMarkData start = null;
    RouteMarkData finish = null;
    final List<RouteMarkData> stops = new ArrayList<>();
    for (RouteMarkData point : points)
    {
      if (point.mPointType == RouteMarkType.Start)
        start = point;
      else if (point.mPointType == RouteMarkType.Finish)
        finish = point;
      else if (!point.mIsPassed)
        stops.add(point);
    }
    if (finish == null)
      return null;
    stops.sort(Comparator.comparingInt(point -> point.mIntermediateIndex));

    final Uri.Builder builder = Uri.parse("https://www.google.com/maps/dir/").buildUpon()
                                    .appendQueryParameter("api", "1");
    // While navigating the start has been passed, so Google Maps starts from the current location.
    final boolean fromHere = start == null || start.mIsMyPosition || RoutingController.get().isNavigating();
    if (!fromHere)
      builder.appendQueryParameter("origin", latLon(start));
    builder.appendQueryParameter("destination", latLon(finish));
    if (!stops.isEmpty())
    {
      final StringBuilder waypoints = new StringBuilder();
      for (int i = 0; i < Math.min(stops.size(), MAX_STOPS); i++)
      {
        if (i > 0)
          waypoints.append('|');
        waypoints.append(latLon(stops.get(i)));
      }
      builder.appendQueryParameter("waypoints", waypoints.toString());
    }
    builder.appendQueryParameter("travelmode", "driving");
    return builder.build();
  }

  @NonNull
  private static String latLon(@NonNull RouteMarkData point)
  {
    return String.format(Locale.ROOT, "%.6f,%.6f", point.mLat, point.mLon);
  }
}

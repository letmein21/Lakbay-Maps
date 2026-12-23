package app.organicmaps.parking;

import android.content.Context;
import android.location.Location;
import android.os.SystemClock;
import android.text.format.DateUtils;
import androidx.annotation.DrawableRes;
import androidx.annotation.NonNull;
import androidx.annotation.StringRes;
import app.organicmaps.MwmApplication;
import app.organicmaps.R;
import app.organicmaps.sdk.bookmarks.data.BookmarkManager;
import app.organicmaps.sdk.bookmarks.data.Icon;
import java.util.concurrent.TimeUnit;

/**
 * "I parked here": one saved spot, kept as a bookmark in its own list so it shows on the map, syncs and
 * can be routed to like any bookmark. Saving a new spot replaces only the previous parking spot.
 */
public final class ParkingSpot
{
  // Index 1 of PredefinedColors is red, which stands out on the map in both themes.
  private static final int COLOR_RED = 1;
  // An older fix may be from before the phone moved, for example with location turned off on the way.
  private static final long MAX_FIX_AGE_NANOS = TimeUnit.MINUTES.toNanos(1);

  public enum Vehicle
  {
    CAR(R.string.parked_vehicle_car, R.string.parked_car, "Car", app.organicmaps.sdk.R.drawable.ic_bookmark_car),
    MOTORCYCLE(R.string.parked_vehicle_motorcycle, R.string.parked_motorcycle, "Motorcycle",
               app.organicmaps.sdk.R.drawable.ic_bookmark_motorcycle),
    BICYCLE(R.string.parked_vehicle_bicycle, R.string.parked_bicycle, "BicycleParking",
            app.organicmaps.sdk.R.drawable.ic_bookmark_bicycle_parking),
    OTHER(R.string.parked_vehicle_other, R.string.parked_other, "Parking",
          app.organicmaps.sdk.R.drawable.ic_bookmark_parking);

    @StringRes
    public final int label;
    @StringRes
    final int bookmarkName;
    // Core name of the bookmark icon, see kml::BookmarkIcon.
    final String iconName;
    @DrawableRes
    public final int icon;

    Vehicle(@StringRes int label, @StringRes int bookmarkName, @NonNull String iconName, @DrawableRes int icon)
    {
      this.label = label;
      this.bookmarkName = bookmarkName;
      this.iconName = iconName;
      this.icon = icon;
    }
  }

  private ParkingSpot() {}

  /**
   * Saves the current location as the parking spot.
   * @return the new bookmark id, or -1 when there is no recent location fix
   */
  public static long save(@NonNull Context context, @NonNull Vehicle vehicle)
  {
    final Location location = MwmApplication.from(context).getLocationHelper().getSavedLocation();
    if (location == null
        || SystemClock.elapsedRealtimeNanos() - location.getElapsedRealtimeNanos() > MAX_FIX_AGE_NANOS)
      return -1;

    final String savedAt = DateUtils.formatDateTime(context, System.currentTimeMillis(),
                                                    DateUtils.FORMAT_SHOW_DATE | DateUtils.FORMAT_SHOW_TIME
                                                        | DateUtils.FORMAT_ABBREV_MONTH);
    return BookmarkManager.INSTANCE.saveParkingSpot(
        context.getString(R.string.parking_list_name), location.getLatitude(), location.getLongitude(),
        context.getString(vehicle.bookmarkName), context.getString(R.string.parked_saved_at, savedAt), COLOR_RED,
        Icon.getTypeByName(vehicle.iconName));
  }

  /** The saved spot's bookmark id, or -1 when there is none. */
  public static long findBookmarkId()
  {
    return BookmarkManager.INSTANCE.getParkingSpot();
  }

  /** Shows the saved spot on the map with its place page, where "Route to" leads back to it. */
  public static boolean show()
  {
    final long bookmarkId = findBookmarkId();
    if (bookmarkId < 0)
      return false;
    BookmarkManager.INSTANCE.showBookmarkOnMap(bookmarkId);
    return true;
  }
}

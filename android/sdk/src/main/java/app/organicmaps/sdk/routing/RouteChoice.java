package app.organicmaps.sdk.routing;

import androidx.annotation.Keep;
import androidx.annotation.NonNull;

/**
 * A route the user can switch to from the route choices list. Created by the core, see
 * RoutingManager::RouteChoice.
 */
// Used by JNI.
@Keep
public final class RouteChoice
{
  // Same order as RoutingManager::RouteChoice::Kind.
  public static final int KIND_SAVED = 0;
  public static final int KIND_NO_MOTORWAYS = 1;
  public static final int KIND_NO_TOLLS = 2;
  public static final int KIND_NO_UNPAVED = 3;
  public static final int KIND_NO_STEPS = 4;

  public final int kind;
  /** Avoid options bit mask of this choice, passed back unchanged when the choice is selected. */
  public final int avoid;
  public final double timeSec;
  public final double distanceMeters;
  /** Road the route follows longest, empty when unnamed. */
  @NonNull
  public final String via;
  public final boolean selected;

  public RouteChoice(int kind, int avoid, double timeSec, double distanceMeters, @NonNull String via,
                     boolean selected)
  {
    this.kind = kind;
    this.avoid = avoid;
    this.timeSec = timeSec;
    this.distanceMeters = distanceMeters;
    this.via = via;
    this.selected = selected;
  }
}

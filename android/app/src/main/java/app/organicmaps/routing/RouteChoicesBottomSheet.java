package app.organicmaps.routing;

import android.content.Context;
import android.content.DialogInterface;
import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.annotation.StringRes;
import androidx.fragment.app.FragmentActivity;
import app.organicmaps.R;
import app.organicmaps.sdk.Framework;
import app.organicmaps.sdk.routing.RouteChoice;
import app.organicmaps.sdk.routing.RoutingController;
import app.organicmaps.sdk.util.StringUtils;
import app.organicmaps.util.UiUtils;
import com.google.android.material.bottomsheet.BottomSheetDialogFragment;
import com.google.android.material.radiobutton.MaterialRadioButton;
import com.google.android.material.textview.MaterialTextView;

/**
 * Lists the route with the saved route options and up to two alternatives (no freeways, no tolls, and so on).
 * Picking one applies to this trip only. While navigating, Lakbay reroutes from the current position.
 */
public class RouteChoicesBottomSheet extends BottomSheetDialogFragment
{
  private static final String TAG = RouteChoicesBottomSheet.class.getSimpleName();

  private LinearLayout mList;
  private MaterialTextView mMessage;
  private View mStatus;
  private View mNote;
  // Set once a choice is tapped, so dismissing doesn't cancel the new route.
  private boolean mChoiceMade;

  public static void show(@NonNull FragmentActivity activity)
  {
    if (activity.getSupportFragmentManager().findFragmentByTag(TAG) == null)
      new RouteChoicesBottomSheet().show(activity.getSupportFragmentManager(), TAG);
  }

  /** Route choices exist for the modes whose route options offer alternatives. */
  public static boolean isAvailable()
  {
    final RoutingController controller = RoutingController.get();
    return controller.isBuilt() && !controller.isTransitType() && !controller.isRulerRouterType();
  }

  @Nullable
  @Override
  public View onCreateView(@NonNull LayoutInflater inflater, @Nullable ViewGroup container,
                           @Nullable Bundle savedInstanceState)
  {
    final View view = inflater.inflate(R.layout.route_choices_bottom_sheet, container, false);
    mList = view.findViewById(R.id.route_choices_list);
    mMessage = view.findViewById(R.id.route_choices_message);
    mStatus = view.findViewById(R.id.route_choices_status);
    mNote = view.findViewById(R.id.route_choices_note);
    Framework.nativeFindRouteChoices(this::onRouteChoices);
    return view;
  }

  @Override
  public void onDismiss(@NonNull DialogInterface dialog)
  {
    super.onDismiss(dialog);
    if (!mChoiceMade)
      Framework.nativeCancelRouteChoices();
  }

  private void onRouteChoices(@NonNull RouteChoice[] choices)
  {
    if (!isAdded() || mList == null)
      return;

    UiUtils.hide(mStatus.findViewById(R.id.route_choices_progress));
    if (choices.length == 0)
    {
      mMessage.setText(R.string.route_choices_unavailable);
      return;
    }

    if (choices.length == 1)
      mMessage.setText(R.string.route_choices_single);
    else
      UiUtils.hide(mStatus);
    UiUtils.show(mNote);

    final LayoutInflater inflater = LayoutInflater.from(requireContext());
    for (RouteChoice choice : choices)
      mList.addView(createRow(inflater, choice));
  }

  @NonNull
  private View createRow(@NonNull LayoutInflater inflater, @NonNull RouteChoice choice)
  {
    final Context context = requireContext();
    final View row = inflater.inflate(R.layout.route_choice_row, mList, false);
    final MaterialRadioButton radio = row.findViewById(R.id.route_choice_radio);
    final MaterialTextView title = row.findViewById(R.id.route_choice_title);
    final MaterialTextView details = row.findViewById(R.id.route_choice_details);

    radio.setChecked(choice.selected);
    title.setText(getTitle(choice.kind));

    String text = getString(R.string.route_choice_time_distance, formatDuration(context, choice.timeSec),
                            StringUtils.nativeFormatDistance(choice.distanceMeters).toString(context));
    if (!choice.via.isEmpty())
      text += " · " + getString(R.string.route_choice_via, choice.via);
    details.setText(text);

    String description = title.getText() + ", " + text;
    if (choice.selected)
      description += ", " + getString(R.string.route_choice_selected);
    row.setContentDescription(description);

    row.setOnClickListener(v -> onChoiceClicked(choice));
    return row;
  }

  private void onChoiceClicked(@NonNull RouteChoice choice)
  {
    mChoiceMade = true;
    // Selecting the current row again is allowed: when routes were identical it also resets the trip's choice.
    if (!Framework.nativeSelectRouteChoice(choice.kind, choice.avoid))
      RoutingController.get().rebuildPlannedRoute();
    dismiss();
  }

  @StringRes
  private static int getTitle(int kind)
  {
    return switch (kind)
    {
      case RouteChoice.KIND_NO_MOTORWAYS -> R.string.route_choice_no_motorways;
      case RouteChoice.KIND_NO_TOLLS -> R.string.route_choice_no_tolls;
      case RouteChoice.KIND_NO_UNPAVED -> R.string.route_choice_no_unpaved;
      case RouteChoice.KIND_NO_STEPS -> R.string.route_choice_no_steps;
      default -> R.string.route_choice_saved;
    };
  }

  @NonNull
  private static String formatDuration(@NonNull Context context, double seconds)
  {
    final long totalMinutes = Math.max(1, Math.round(seconds / 60));
    final long hours = totalMinutes / 60;
    final long minutes = totalMinutes % 60;
    final String min = context.getString(R.string.minute);
    if (hours == 0)
      return minutes + " " + min;
    return hours + " " + context.getString(R.string.hour) + " " + minutes + " " + min;
  }
}

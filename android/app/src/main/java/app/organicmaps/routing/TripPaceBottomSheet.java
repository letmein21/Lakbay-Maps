package app.organicmaps.routing;

import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Toast;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.FragmentActivity;
import app.organicmaps.MwmApplication;
import app.organicmaps.R;
import app.organicmaps.sdk.Framework;
import app.organicmaps.sdk.routing.RoutingInfo;
import app.organicmaps.sdk.util.Config;
import app.organicmaps.util.UiUtils;
import com.google.android.material.bottomsheet.BottomSheetDialogFragment;
import com.google.android.material.button.MaterialButton;
import com.google.android.material.button.MaterialButtonToggleGroup;
import com.google.android.material.materialswitch.MaterialSwitch;
import com.google.android.material.slider.Slider;
import com.google.android.material.textview.MaterialTextView;

/** Sets the steady speed for the trip pace estimate and how often navigation speaks the trip status. */
public class TripPaceBottomSheet extends BottomSheetDialogFragment
{
  private static final String TAG = TripPaceBottomSheet.class.getSimpleName();
  private static final int[] STATUS_MINUTES = {0, 5, 10, 15};
  private static final int[] STATUS_BUTTONS = {R.id.trip_status_off, R.id.trip_status_5, R.id.trip_status_10,
                                               R.id.trip_status_15};
  // Slider range in the user's units: km/h, or mph for imperial units.
  private static final float METRIC_MIN = 10, METRIC_MAX = 130, IMPERIAL_MIN = 5, IMPERIAL_MAX = 80, STEP = 5;
  private static final float DEFAULT_METRIC = 50, DEFAULT_IMPERIAL = 30;

  private MaterialSwitch mSwitch;
  private Slider mSlider;
  private MaterialTextView mPreview;

  public static void show(@NonNull FragmentActivity activity)
  {
    if (activity.getSupportFragmentManager().findFragmentByTag(TAG) == null)
      new TripPaceBottomSheet().show(activity.getSupportFragmentManager(), TAG);
  }

  @Nullable
  @Override
  public View onCreateView(@NonNull LayoutInflater inflater, @Nullable ViewGroup container,
                           @Nullable Bundle savedInstanceState)
  {
    final View view = inflater.inflate(R.layout.trip_pace_bottom_sheet, container, false);
    mSwitch = view.findViewById(R.id.trip_pace_switch);
    mSlider = view.findViewById(R.id.trip_pace_slider);
    mPreview = view.findViewById(R.id.trip_pace_preview);

    final boolean imperial = TripPace.isImperial();
    final float min = imperial ? IMPERIAL_MIN : METRIC_MIN;
    final float max = imperial ? IMPERIAL_MAX : METRIC_MAX;
    mSlider.setValueFrom(min);
    mSlider.setValueTo(max);
    mSlider.setStepSize(STEP);
    final float saved = TripPace.isPaceSet() ? (float) TripPace.toDisplaySpeed(TripPace.getPaceMps())
                                             : (imperial ? DEFAULT_IMPERIAL : DEFAULT_METRIC);
    // The slider only accepts values on its steps.
    mSlider.setValue(Math.max(min, Math.min(max, min + Math.round((saved - min) / STEP) * STEP)));
    mSlider.setLabelFormatter(value -> TripPace.formatSpeed(TripPace.fromDisplaySpeed(value)));
    mSlider.addOnChangeListener((slider, value, fromUser) -> {
      if (fromUser)
        savePace();
    });

    mSwitch.setChecked(TripPace.isPaceSet());
    mSwitch.setOnCheckedChangeListener((button, checked) -> savePace());

    final MaterialButtonToggleGroup interval = view.findViewById(R.id.trip_status_interval);
    for (int i = 1; i < STATUS_MINUTES.length; i++)
    {
      final MaterialButton button = view.findViewById(STATUS_BUTTONS[i]);
      button.setText(getString(R.string.trip_status_interval_minutes, STATUS_MINUTES[i]));
    }
    final int savedMinutes = Config.getTripStatusMinutes();
    int checked = R.id.trip_status_off;
    for (int i = 0; i < STATUS_MINUTES.length; i++)
    {
      if (STATUS_MINUTES[i] == savedMinutes)
        checked = STATUS_BUTTONS[i];
    }
    interval.check(checked);
    interval.addOnButtonCheckedListener((group, buttonId, isChecked) -> {
      if (!isChecked)
        return;
      for (int i = 0; i < STATUS_BUTTONS.length; i++)
      {
        if (STATUS_BUTTONS[i] == buttonId)
          Config.setTripStatusMinutes(STATUS_MINUTES[i]);
      }
    });

    view.findViewById(R.id.trip_status_speak).setOnClickListener(v -> speakNow());
    updatePreview();
    return view;
  }

  private void savePace()
  {
    TripPace.setPaceMps(mSwitch.isChecked() ? TripPace.fromDisplaySpeed(mSlider.getValue()) : 0);
    updatePreview();
  }

  private void updatePreview()
  {
    mSlider.setEnabled(mSwitch.isChecked());
    final RoutingInfo info = Framework.nativeGetRouteFollowingInfo();
    final String line = info == null ? null : TripPace.describePace(requireContext(), info);
    UiUtils.showIf(line != null, mPreview);
    if (line != null)
      mPreview.setText(line);
  }

  private void speakNow()
  {
    final RoutingInfo info = Framework.nativeGetRouteFollowingInfo();
    if (info == null)
      return;
    if (!TripPace.speakStatus(requireContext(), info,
                              MwmApplication.from(requireContext()).getLocationHelper().getSavedLocation()))
      Toast.makeText(requireContext(), R.string.trip_status_voice_off, Toast.LENGTH_SHORT).show();
  }
}

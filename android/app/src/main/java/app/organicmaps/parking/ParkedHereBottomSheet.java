package app.organicmaps.parking;

import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.Toast;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.FragmentActivity;
import app.organicmaps.R;
import com.google.android.material.bottomsheet.BottomSheetDialogFragment;
import com.google.android.material.imageview.ShapeableImageView;
import com.google.android.material.textview.MaterialTextView;

/** Picks the vehicle icon for "I parked here", then saves the current location. */
public class ParkedHereBottomSheet extends BottomSheetDialogFragment
{
  private static final String TAG = ParkedHereBottomSheet.class.getSimpleName();

  private MaterialTextView mMessage;

  public static void show(@NonNull FragmentActivity activity)
  {
    if (activity.getSupportFragmentManager().findFragmentByTag(TAG) == null)
      new ParkedHereBottomSheet().show(activity.getSupportFragmentManager(), TAG);
  }

  @Nullable
  @Override
  public View onCreateView(@NonNull LayoutInflater inflater, @Nullable ViewGroup container,
                           @Nullable Bundle savedInstanceState)
  {
    final View view = inflater.inflate(R.layout.parked_here_bottom_sheet, container, false);
    mMessage = view.findViewById(R.id.parked_here_message);
    final LinearLayout vehicles = view.findViewById(R.id.parked_vehicles);
    for (ParkingSpot.Vehicle vehicle : ParkingSpot.Vehicle.values())
    {
      final View row = inflater.inflate(R.layout.parked_vehicle_row, vehicles, false);
      final ShapeableImageView icon = row.findViewById(R.id.parked_vehicle_icon);
      icon.setImageResource(vehicle.icon);
      final MaterialTextView label = row.findViewById(R.id.parked_vehicle_label);
      label.setText(vehicle.label);
      row.setOnClickListener(v -> onVehicleClicked(vehicle));
      vehicles.addView(row);
    }
    return view;
  }

  private void onVehicleClicked(@NonNull ParkingSpot.Vehicle vehicle)
  {
    if (ParkingSpot.save(requireContext(), vehicle) < 0)
    {
      // Keep the sheet open so the user can try again once the location is known.
      mMessage.setText(R.string.parked_no_location);
      return;
    }
    Toast.makeText(requireContext(), R.string.parked_saved, Toast.LENGTH_SHORT).show();
    ParkingSpot.show();
    dismiss();
  }
}

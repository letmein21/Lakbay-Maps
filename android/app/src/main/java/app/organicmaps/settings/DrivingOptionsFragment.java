package app.organicmaps.settings;

import android.app.Activity;
import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.CompoundButton;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.Fragment;
import app.organicmaps.R;
import app.organicmaps.base.BaseMwmToolbarFragment;
import app.organicmaps.sdk.Router;
import app.organicmaps.sdk.routing.RoutingController;
import app.organicmaps.sdk.routing.RoutingOptions;
import app.organicmaps.sdk.settings.RoadType;
import com.google.android.material.materialswitch.MaterialSwitch;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

public class DrivingOptionsFragment extends Fragment
{
  private static final String ARG_MOTORCYCLE = "motorcycle";

  static DrivingOptionsFragment forMotorcycle()
  {
    Bundle args = new Bundle();
    args.putBoolean(ARG_MOTORCYCLE, true);
    DrivingOptionsFragment fragment = new DrivingOptionsFragment();
    fragment.setArguments(args);
    return fragment;
  }

  @Nullable
  @Override
  public View onCreateView(@NonNull LayoutInflater inflater, @Nullable ViewGroup container,
                           @Nullable Bundle savedInstanceState)
  {
    View root = inflater.inflate(R.layout.fragment_driving_options, container, false);
    initViews(root);
    return root;
  }

  private void initViews(@NonNull View root)
  {
    Router router = getArguments() != null && getArguments().getBoolean(ARG_MOTORCYCLE)
                    ? Router.Motorcycle : Router.Vehicle;
    root.findViewById(R.id.motorcycle_routing_note).setVisibility(router == Router.Motorcycle ? View.VISIBLE : View.GONE);
    bindSwitch(root, R.id.avoid_tolls_btn, RoadType.Toll, router);
    bindSwitch(root, R.id.avoid_motorways_btn, RoadType.Motorway, router);
    bindSwitch(root, R.id.avoid_ferries_vehicle_btn, RoadType.Ferry, router);
    bindSwitch(root, R.id.avoid_dirty_roads_vehicle_btn, RoadType.Dirty, router);
    bindSwitch(root, R.id.avoid_paved_roads_vehicle_btn, RoadType.Paved, router);
  }

  private static void bindSwitch(View root, int id, RoadType type, Router router)
  {
    MaterialSwitch button = root.findViewById(id);
    button.setChecked(RoutingOptions.hasOption(type, router));
    button.setOnCheckedChangeListener(new ToggleRoutingOptionListener(type, root, router));
  }

  private record
      ToggleRoutingOptionListener(@NonNull RoadType mRoadType, @NonNull View mRoot, @NonNull Router mRouterType)
      implements CompoundButton.OnCheckedChangeListener {
    @Override
    public void onCheckedChanged(CompoundButton buttonView, boolean isChecked)
    {
      if (isChecked)
      {
        if (mRoadType == RoadType.Dirty)
        {
          MaterialSwitch btn = mRoot.findViewById(R.id.avoid_paved_roads_vehicle_btn);
          btn.setChecked(false);
        }
        else if (mRoadType == RoadType.Paved)
        {
          MaterialSwitch btn = mRoot.findViewById(R.id.avoid_dirty_roads_vehicle_btn);
          btn.setChecked(false);
        }
        RoutingOptions.addOption(mRoadType, mRouterType);
      }
      else
        RoutingOptions.removeOption(mRoadType, mRouterType);
    }
  }
}

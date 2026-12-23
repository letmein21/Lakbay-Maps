#include <jni.h>
#include "app/organicmaps/sdk/Framework.hpp"
#include "app/organicmaps/sdk/core/jni_helper.hpp"
#include "routing/routing_options.hpp"
#include "routing/router.hpp"

static routing::RoutingOptions::Option makeValue(jint option)
{
  auto const opt = static_cast<uint8_t>(1u << static_cast<int>(option));
  CHECK_LESS(opt, static_cast<uint8_t>(routing::RoutingOptions::Option::Max), ("invalid option", option));
  return static_cast<routing::RoutingOptions::Option>(opt);
}

static routing::RoutingOptions LoadOptions(jint routerType)
{
  using routing::RouterType;
  using routing::RoutingOptions;
  using routing::VehicleType;
  switch (static_cast<RouterType>(routerType))
  {
  case RouterType::Vehicle: return RoutingOptions::LoadOptionsFromSettings(VehicleType::Car);
  case RouterType::Motorcycle: return RoutingOptions::LoadOptionsFromSettings(VehicleType::Car, true);
  case RouterType::Bicycle: return RoutingOptions::LoadOptionsFromSettings(VehicleType::Bicycle);
  case RouterType::Pedestrian:
  case RouterType::Transit: return RoutingOptions::LoadOptionsFromSettings(VehicleType::Pedestrian);
  default: UNREACHABLE();
  }
}

extern "C"
{
JNIEXPORT jboolean JNICALL Java_app_organicmaps_sdk_routing_RoutingOptions_nativeHasOption(JNIEnv *, jclass,
                                                                                           jint option, jint vehicle)
{
  CHECK(g_framework, ("Framework isn't created yet!"));
  routing::RoutingOptions routingOptions = LoadOptions(vehicle);
  routing::RoutingOptions::Option opt = makeValue(option);
  return static_cast<jboolean>(routingOptions.Has(opt));
}

JNIEXPORT void JNICALL Java_app_organicmaps_sdk_routing_RoutingOptions_nativeAddOption(JNIEnv *, jclass, jint option,
                                                                                       jint vehicle)
{
  CHECK(g_framework, ("Framework isn't created yet!"));
  routing::RoutingOptions routingOptions = LoadOptions(vehicle);
  routing::RoutingOptions::Option opt = makeValue(option);
  routingOptions.Add(opt);
  routing::RoutingOptions::SaveOptionsToSettings(routingOptions);
}

JNIEXPORT void JNICALL Java_app_organicmaps_sdk_routing_RoutingOptions_nativeRemoveOption(JNIEnv *, jclass, jint option,
                                                                                          jint vehicle)
{
  CHECK(g_framework, ("Framework isn't created yet!"));
  routing::RoutingOptions routingOptions = LoadOptions(vehicle);
  routing::RoutingOptions::Option opt = makeValue(option);
  routingOptions.Remove(opt);
  routing::RoutingOptions::SaveOptionsToSettings(routingOptions);
}
}

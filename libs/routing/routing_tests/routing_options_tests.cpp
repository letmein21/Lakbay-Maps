#include "testing/testing.hpp"

#include "routing/routing_options.hpp"

#include "platform/settings.hpp"
#include "base/scope_guard.hpp"

#include <cstdint>
#include <map>
#include <vector>

using namespace routing;

namespace
{
using OptionType = RoutingOptions::OptionType;

class RoutingOptionsTests
{
public:
  RoutingOptionsTests() { m_savedOptions = RoutingOptions::LoadOptionsFromSettings(VehicleType::Car); }

  ~RoutingOptionsTests() { RoutingOptions::SaveOptionsToSettings(m_savedOptions); }

private:
  RoutingOptions m_savedOptions;
};

RoutingOptions CreateOptions(std::vector<RoutingOptions::Option> const & include)
{
  RoutingOptions options;

  for (auto type : include)
    options.Add(type);

  return options;
}

void Checker(std::vector<RoutingOptions::Option> const & include)
{
  RoutingOptions options = CreateOptions(include);

  for (auto type : include)
    TEST(options.Has(type), ());

  auto max = static_cast<OptionType>(RoutingOptions::Option::Max);
  for (uint8_t i = 1; i < max; i <<= 1)
  {
    bool hasInclude = false;
    auto type = static_cast<RoutingOptions::Option>(i);
    for (auto has : include)
      hasInclude |= (type == has);

    if (!hasInclude)
      TEST(!options.Has(static_cast<RoutingOptions::Option>(i)), ());
  }
}

UNIT_TEST(RoutingOptionTest)
{
  Checker({RoutingOptions::Option::Toll, RoutingOptions::Option::Motorway, RoutingOptions::Option::Dirty});
  Checker({RoutingOptions::Option::Toll, RoutingOptions::Option::Dirty});

  Checker({RoutingOptions::Option::Toll, RoutingOptions::Option::Ferry, RoutingOptions::Option::Dirty});

  Checker({RoutingOptions::Option::Dirty});
  Checker({RoutingOptions::Option::Toll});
  Checker({RoutingOptions::Option::Dirty, RoutingOptions::Option::Motorway});
  Checker({});
}

UNIT_CLASS_TEST(RoutingOptionsTests, GetSetTest)
{
  RoutingOptions options =
      CreateOptions({RoutingOptions::Option::Toll, RoutingOptions::Option::Motorway, RoutingOptions::Option::Dirty});

  RoutingOptions::SaveOptionsToSettings(options);
  RoutingOptions fromSettings = RoutingOptions::LoadOptionsFromSettings(VehicleType::Car);

  TEST_EQUAL(options.GetOptions(), fromSettings.GetOptions(), ());
}
UNIT_TEST(IndependentRoadProfilePreferences)
{
  std::string const car = "avoid_routing_options_car";
  std::string const bike = "avoid_routing_options_bicycle";
  std::string const moto = "avoid_routing_options_motorcycle";
  std::map<std::string, std::string> saved;
  for (auto const & key : {car, bike, moto})
  {
    std::string value;
    if (settings::Get(key, value)) saved.emplace(key, value);
    settings::Delete(key);
  }
  SCOPE_GUARD(restoreSettings, [&]
  {
    for (auto const & key : {car, bike, moto})
    {
      if (auto const found = saved.find(key); found != saved.end())
        settings::Set(key, found->second);
      else
        settings::Delete(key);
    }
  });

  settings::Set(car, std::string("58"));  // Legacy toll, ferry, dirt, and steps.
  RoutingOptions::SaveOptionsToSettings(RoutingOptions(RoutingOptions::Motorway, VehicleType::Car));
  auto cycling = RoutingOptions::LoadOptionsFromSettings(VehicleType::Bicycle);
  TEST_EQUAL(cycling.GetOptions(), RoutingOptions::Ferry | RoutingOptions::Dirty | RoutingOptions::Steps, ());
  auto motorcycling = RoutingOptions::LoadOptionsFromSettings(VehicleType::Car, true);
  TEST_EQUAL(motorcycling.GetOptions(), 0, ());
  motorcycling.Add(RoutingOptions::Toll);
  RoutingOptions::SaveOptionsToSettings(motorcycling);
  TEST_EQUAL(RoutingOptions::LoadOptionsFromSettings(VehicleType::Car).GetOptions(), RoutingOptions::Motorway, ());
  TEST_EQUAL(RoutingOptions::LoadOptionsFromSettings(VehicleType::Car, true).GetOptions(), RoutingOptions::Toll, ());
  TEST_EQUAL(RoutingOptions::LoadOptionsFromSettings(VehicleType::Bicycle).GetOptions(), cycling.GetOptions(), ());
}

UNIT_TEST(LegacyBicycleFreewayChoiceIsIgnored)
{
  std::string const bike = "avoid_routing_options_bicycle";
  std::string previous;
  bool const hadPrevious = settings::Get(bike, previous);
  SCOPE_GUARD(restoreSettings, [&]
  {
    if (hadPrevious)
      settings::Set(bike, previous);
    else
      settings::Delete(bike);
  });

  // Earlier Lakbay builds let bicycles store a freeway avoidance next to tolls.
  settings::Set(bike, std::to_string(RoutingOptions::Motorway | RoutingOptions::Toll));
  auto const cycling = RoutingOptions::LoadOptionsFromSettings(VehicleType::Bicycle);
  TEST_EQUAL(cycling.GetOptions(), RoutingOptions::Toll, ());
  RoutingOptions::SaveOptionsToSettings(cycling);
  std::string stored;
  TEST(settings::Get(bike, stored), ());
  TEST_EQUAL(stored, std::to_string(RoutingOptions::Toll), ());
}

UNIT_TEST(MotorcycleAndBicycleRoadAvoidances)
{
  RoutingOptions options;
  options.Add(RoutingOptions::Toll);
  options.Add(RoutingOptions::Motorway);
  options.Add(RoutingOptions::Dirty);
  TEST_EQUAL(options.GetOptions() & RoutingOptions::kVehicleOptionsMask, options.GetOptions(), ());
  TEST_EQUAL(options.GetOptions() & RoutingOptions::kBicycleOptionsMask,
             static_cast<RoutingOptions::OptionType>(RoutingOptions::Toll | RoutingOptions::Dirty), ());
  options.Add(RoutingOptions::Paved);
  TEST(!options.Has(RoutingOptions::Dirty), ());
  TEST(options.Has(RoutingOptions::Toll), ());
  TEST(options.Has(RoutingOptions::Motorway), ());
}

}  // namespace

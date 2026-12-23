#include "testing/testing.hpp"

#include "routing/base/astar_algorithm.hpp"
#include "routing/routing_options.hpp"
#include "routing/routing_tests/routing_algorithm.hpp"

#include "routing_common/bicycle_model.hpp"
#include "routing_common/car_model.hpp"

#include "indexer/classificator.hpp"
#include "indexer/classificator_loader.hpp"
#include "indexer/feature_data.hpp"

namespace profile_route_choice_test
{
using namespace routing;
using routing_test::SimpleEdge;
using routing_test::UndirectedGraph;
using Path = std::vector<uint32_t>;

feature::TypesHolder Road(std::initializer_list<uint32_t> tags)
{
  feature::TypesHolder types(feature::GeomType::Line);
  for (auto const tag : tags)
    types.Add(tag);
  return types;
}

// Each branch joins the same endpoints via its own intermediate junction. Use only
// eligible streets, with distance divided by the model's effective routing speed.
void AddBranch(UndirectedGraph & graph, VehicleModelInterface const & model, RoutingOptions avoid,
               feature::TypesHolder const & types, uint32_t via, double distanceKm)
{
  if (!model.IsRoad(types))
    return;
  for (auto const tag : types)
  {
    auto const option = RoutingOptionsClassifier::Instance().Get(tag);
    if (option && avoid.Has(*option))
      return;
  }
  auto const speed = model.GetSpeed(types, SpeedParams({}, kInvalidSpeed, false)).m_weight;
  TEST_GREATER(speed, 0.0, ());
  double const secondsPerEdge = 1800.0 * distanceKm / speed;
  graph.AddEdge(0, via, secondsPerEdge);
  graph.AddEdge(via, 3, secondsPerEdge);
}

void CheckBothDirections(UndirectedGraph & graph, uint32_t expectedVia)
{
  using Search = AStarAlgorithm<uint32_t, SimpleEdge, double>;
  for (auto const start : {0u, 3u})
  {
    auto const end = 3u - start;
    Search::ParamsForTests<> params(graph, start, end);
    RoutingResult<uint32_t, double> result;
    TEST_EQUAL(Search().FindPathBidirectional(params, result), Search::Result::OK, ());
    TEST_EQUAL(result.m_path, (Path{start, expectedVia, end}), ());
  }
}

UNIT_TEST(Routing_ProfileAndAvoidanceRouteChoice)
{
  classificator::Load();
  auto const & c = classif();
  auto const car = CarModelFactory(nullptr).GetVehicleModel();
  auto const motorcycle = CarModelFactory(nullptr, true).GetVehicleModel();
  auto const bicycle = BicycleModelFactory().GetVehicleModel();
  auto const residential = c.GetTypeByPath({"highway", "residential"});
  auto const goodPavement = c.GetTypeByPath({"psurface", "paved_good"});
  auto const paved = Road({residential, goodPavement});
  auto const gravel = Road({residential, c.GetTypeByPath({"psurface", "unpaved_good"})});
  auto const cycleway = Road({c.GetTypeByPath({"highway", "cycleway"}), goodPavement});
  for (auto const & model : {car, motorcycle})
  {
    UndirectedGraph graph;
    AddBranch(graph, *model, {}, gravel, 1, 1.0);
    AddBranch(graph, *model, {}, paved, 2, 3.0);
    CheckBothDirections(graph, model == car ? 1 : 2);
  }
  for (auto const & model : {car, motorcycle, bicycle})
  {
    UndirectedGraph graph;
    AddBranch(graph, *model, {}, cycleway, 1, 0.3);
    AddBranch(graph, *model, {}, paved, 2, 3.0);
    CheckBothDirections(graph, model == bicycle ? 1 : 2);
  }
  for (auto const option : {RoutingOptions::Toll, RoutingOptions::Motorway})
  {
    auto const shortcut = option == RoutingOptions::Toll
        ? Road({residential, goodPavement, c.GetTypeByPath({"hwtag", "toll"})})
        : Road({c.GetTypeByPath({"highway", "motorway"}), goodPavement});
    for (bool const avoidShortcut : {false, true})
    {
      RoutingOptions preferences;
      if (avoidShortcut)
        preferences.Add(option);
      UndirectedGraph graph;
      AddBranch(graph, *motorcycle, preferences, shortcut, 1, 0.5);
      AddBranch(graph, *motorcycle, preferences, paved, 2, 3.0);
      CheckBothDirections(graph, avoidShortcut ? 2 : 1);
    }
  }
}
}  // namespace profile_route_choice_test

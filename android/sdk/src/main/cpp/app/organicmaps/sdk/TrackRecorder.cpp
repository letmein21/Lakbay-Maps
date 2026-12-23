#include "Framework.hpp"

#include "map/gps_tracker.hpp"

#include "app/organicmaps/sdk/core/jni_helper.hpp"

#include <chrono>

#include "indexer/classificator.hpp"
#include "indexer/data_source.hpp"
#include "indexer/scales.hpp"
#include "geometry/mercator.hpp"
#include "geometry/clipping.hpp"
#include "geometry/rect_intersect.hpp"
#include "cppjansson/cppjansson.hpp"

#include <algorithm>
#include <cmath>
#include <exception>
#include <string_view>
#include <set>

namespace
{
using Clock = std::chrono::steady_clock;

struct PreviewLimit {};

// A schematic at phone resolution needs only the most visible OSM classes.
std::string_view PreviewKind(FeatureType & ft)
{
  using feature::GeomType;
  auto const geometry = ft.GetGeomType();
  std::string_view kind;
  ft.ForEachType([&](uint32_t type)
  {
    if (!kind.empty()) return;
    auto const tag = classif().GetReadableObjectName(type);
    if (geometry == GeomType::Point && (tag == "place-city" || tag == "place-town" || tag == "place-village"
        || tag == "place-suburb" || tag.starts_with("place-city-")))
      kind = "place";
    else if (geometry == GeomType::Area)
    {
      if (tag.starts_with("natural-water") || tag == "landuse-reservoir" || tag == "waterway-riverbank")
        kind = "water";
      else if (tag == "leisure-park" || tag == "natural-wood" || tag == "landuse-forest" || tag == "leisure-nature_reserve")
        kind = "park";
    }
    else if (geometry == GeomType::Line)
    {
      if (tag.starts_with("highway-motorway") || tag.starts_with("highway-trunk") ||
          tag.starts_with("highway-primary") || tag.starts_with("highway-secondary"))
        kind = "major";
      else if (tag.starts_with("highway-tertiary") || tag == "highway-residential" ||
               tag == "highway-unclassified" || tag == "highway-living_street" || tag == "highway-service")
        kind = "road";
      else if (tag == "railway-rail" || tag == "railway-light_rail")
        kind = "rail";
      else if (tag == "waterway-river" || tag == "waterway-canal" || tag == "waterway-stream")
        kind = "river";
    }
  });
  return kind;
}

struct MapPreview
{
  base::JSONPtr features = base::NewJSONArray();
  Clock::time_point deadline;
  size_t scanned = 0, vertices = 0;
  size_t vertexLimit = 0, featureLimit = 0;

  void CheckTime() const
  {
    if (Clock::now() >= deadline) throw PreviewLimit{};
  }

  void Append(std::string_view kind, std::string_view name, std::vector<m2::PointD> const & points, double shift)
  {
    if (points.empty()) return;
    if (vertices + points.size() > vertexLimit || json_array_size(features.get()) >= featureLimit)
      throw PreviewLimit{};
    auto geometry = base::NewJSONArray();
    for (auto const & point : points)
    {
      auto const ll = mercator::ToLatLon(point);
      json_array_append_new(geometry.get(), json_real(std::round((ll.m_lon + shift) * 1e6) / 1e6));
      json_array_append_new(geometry.get(), json_real(std::round(ll.m_lat * 1e6) / 1e6));
    }
    vertices += points.size();
    auto entry = base::NewJSONObject();
    json_object_set_new(entry.get(), "kind", json_stringn(kind.data(), kind.size()));
    if (!name.empty() && name.size() <= 192)
      json_object_set_new(entry.get(), "name", json_stringn(name.data(), name.size()));
    if (kind == "water" && !name.empty() && points.size() >= 3)
    {
      double largest = 0;
      m2::PointD center;
      for (size_t i = 0; i+2 < points.size(); i += 3)
      {
        auto const & a = points[i], & b = points[i+1], & c = points[i+2];
        double const area = std::abs(m2::CrossProduct(b-a, c-a));
        if (area > largest) { largest = area; center = (a+b+c)/3.0; }
      }
      if (largest > 0)
      {
        auto const ll = mercator::ToLatLon(center);
        json_object_set_new(entry.get(), "label", json_pack("[f,f]", ll.m_lon + shift, ll.m_lat));
      }
    }
    json_object_set_new(entry.get(), "points", geometry.release());
    json_array_append_new(features.get(), entry.release());
  }

  void ReadFeature(FeatureType & ft, m2::RectD const & rect, int scale, double shift, bool coarse)
  {
    auto const kind = PreviewKind(ft);
    if (kind.empty() || (coarse && kind != "major" && kind != "place")) return;
    std::string_view name;
    if (kind == "place" || kind == "water" || kind == "major")
    {
      name = ft.GetName(localisation::kDefaultNameIndex);
      if (name.empty()) name = ft.GetName(localisation::kEnglishLanguageIndex);
    }
    if (kind == "place")
    {
      auto const p = ft.GetCenter();
      if (!name.empty() && rect.IsPointInside(p)) Append(kind, name, {p}, shift);
      return;
    }

    std::vector<m2::PointD> part;
    if (ft.GetGeomType() == feature::GeomType::Area)
    {
      auto const & triangles = ft.GetTrianglesAsPoints(scale);
      for (size_t i = 0; i + 2 < triangles.size(); i += 3)
      {
        if (i % 192 == 0) CheckTime();
        auto const & p1 = triangles[i];
        auto p2 = triangles[i+1], p3 = triangles[i+2];
        double const turn = m2::CrossProduct(p2-p1, p3-p1);
        if (turn == 0) continue;
        if (turn > 0) std::swap(p2, p3);
        m2::ClipTriangleByRect(rect, p1, p2, p3,
            [&](m2::PointD const & a, m2::PointD const & b, m2::PointD const & c)
            {
              part.insert(part.end(), {a,b,c});
              if (part.size() == 150) { Append(kind, name, part, shift); part.clear(); }
            });
      }
    }
    else
    {
      auto const & line = ft.GetPoints(scale);
      for (size_t i = 1; i < line.size(); ++i)
      {
        if (i % 64 == 0) CheckTime();
        auto a = line[i-1], b = line[i];
        if (!m2::Intersect(rect, a, b) || a == b) continue;
        if (!part.empty() && a != part.back()) { Append(kind, name, part, shift); part.clear(); }
        if (part.empty()) part.push_back(a);
        part.push_back(b);
        if (part.size() == 300) { Append(kind, name, part, shift); part.clear(); }
      }
    }
    Append(kind, name, part, shift);
  }
};

std::string MakeMapPreview(Framework & framework, double west, double south, double east, double north, int token)
{
  MapPreview preview;
  bool installed = false, partial = false;
  auto const & source = framework.GetDataSource();
  // A static regional inset can be rendered across the date line as two ordinary queries.
  // At continental scale use approximate regional bounds and only the overview pass.
  if (std::isfinite(west) && std::isfinite(east) && std::abs(west) <= 1080 && east > west &&
      south >= -90 && north <= 90 && north > south)
  {
    south = std::clamp(south, -85.05113, 85.05113);
    north = std::clamp(north, -85.05113, 85.05113);
    if (east - west > 360.0)
    {
      west = (west + east) / 2.0 - 180.0;
      east = west + 360.0;
    }
    double const span = east - west;
    bool const overviewOnly = span > 24 || north - south > 24;
    partial = overviewOnly;
    double const wrap = 360.0 * std::floor((west + 180.0) / 360.0);
    double const left = west - wrap, right = left + span;
    struct Cell
    {
      m2::RectD box;
      double shift;
      int scale;
      std::vector<MwmSet::MwmId> regions;
      std::set<FeatureID> drawn;
    };
    std::vector<Cell> cells;
    auto prepare = [&](double lng1, double lng2, double shift)
    {
      m2::RectD const rect(mercator::FromLatLon(south, lng1), mercator::FromLatLon(north, lng2));
      int const scale = std::clamp(scales::GetScaleLevel(rect), scales::GetUpperCountryScale(), 16);
      std::vector<MwmSet::MwmId> regions;
      for (auto const & region : framework.GetRegionsCountryIdByRect(rect, overviewOnly))
      {
        auto const id = source.GetMwmIdByCountryFile(platform::CountryFile(region));
        if (!id.IsAlive() || id.GetInfo()->GetType() != MwmInfo::COUNTRY) { partial = true; continue; }
        regions.push_back(id);
      }
      if (regions.empty()) return;
      int const columns = std::max(1, static_cast<int>(std::round(3 * (lng2 - lng1) / span)));
      for (int row = 0; row < 2; ++row)
        for (int col = 0; col < columns; ++col)
          cells.push_back({{rect.minX() + rect.SizeX() * col / columns, rect.minY() + rect.SizeY() * row / 2,
                            rect.minX() + rect.SizeX() * (col+1) / columns, rect.minY() + rect.SizeY() * (row+1) / 2},
                           shift, scale, regions, {}});
    };
    try
    {
      prepare(left, std::min(180.0, right), wrap);
      if (right > 180) prepare(-180, right - 360, wrap + 360);
      // First reserve space for highways and settlements in every part of the viewport.
      // Each second-pass tile has its own allowance for the more detailed streets and areas.
      for (bool coarse : {true, false})
        for (auto & cell : cells)
        {
          if (overviewOnly && !coarse) continue;
          preview.deadline = Clock::now() + std::chrono::milliseconds((coarse ? 650 : 1000) / cells.size());
          preview.vertexLimit = preview.vertices + (coarse ? 5000 : 11000) / cells.size();
          preview.featureLimit = json_array_size(preview.features.get()) + (coarse ? 280 : 500) / cells.size();
          preview.scanned = 0;
          int const level = coarse ? scales::GetUpperCountryScale() : cell.scale;
          try
          {
            for (auto const & id : cell.regions)
            {
              if (!id.GetInfo()->m_bordersRect.IsIntersect(cell.box)) continue;
              auto const handle = source.GetMwmHandleById(id);
              if (!handle.IsAlive()) { partial = true; continue; }
              installed = true;
              preview.CheckTime();
              source.ForEachInRectForMWM([&](FeatureType & ft)
              {
                if (++preview.scanned > 2400) throw PreviewLimit{};
                preview.CheckTime();
                if (cell.drawn.count(ft.GetID())) return;
                auto const before = preview.vertices;
                preview.ReadFeature(ft, cell.box, level, cell.shift, coarse);
                if (preview.vertices != before) cell.drawn.insert(ft.GetID());
              }, cell.box, level, id);
            }
          }
          catch (PreviewLimit const &) { partial = true; }
          catch (std::exception const &) { partial = true; }
        }
    }
    catch (std::exception const &) { partial = true; }
  }
  auto result = base::NewJSONObject();
  json_object_set_new(result.get(), "token", json_integer(token));
  json_object_set_new(result.get(), "coverage", json_string(!installed ? "none" : (partial ? "partial" : "available")));
  json_object_set_new(result.get(), "features", preview.features.release());
  std::unique_ptr<char, JSONFreeDeleter> buffer(json_dumps(result.get(), JSON_COMPACT | JSON_ENSURE_ASCII | JSON_REAL_PRECISION(10)));
  return buffer ? std::string(buffer.get()) : std::string();
}
}  // namespace

extern "C"
{
JNIEXPORT void JNICALL Java_app_organicmaps_sdk_location_TrackRecorder_nativeSetEnabled(JNIEnv * env, jclass clazz,
                                                                                        jboolean enable)
{
  GpsTracker::Instance().SetEnabled(enable);
  Framework * const f = frm();
  if (f == nullptr)
    return;
  if (enable)
    f->ConnectToGpsTracker();
  else
    f->DisconnectFromGpsTracker();
}

JNIEXPORT jboolean JNICALL Java_app_organicmaps_sdk_location_TrackRecorder_nativeIsEnabled(JNIEnv * env, jclass clazz)
{
  return GpsTracker::Instance().IsEnabled();
}

JNIEXPORT void JNICALL Java_app_organicmaps_sdk_location_TrackRecorder_nativeStartTrackRecording(JNIEnv * env,
                                                                                                 jclass clazz)
{
  frm()->StartTrackRecording();
}

JNIEXPORT void JNICALL Java_app_organicmaps_sdk_location_TrackRecorder_nativeStopTrackRecording(JNIEnv * env,
                                                                                                jclass clazz)
{
  frm()->StopTrackRecording();
}

JNIEXPORT jlong JNICALL Java_app_organicmaps_sdk_location_TrackRecorder_nativeSaveTrackRecordingWithName(JNIEnv * env,
                                                                                                        jclass clazz,
                                                                                                        jstring name)
{
  return static_cast<jlong>(frm()->SaveTrackRecordingWithName(jni::ToNativeString(env, name)));
}

JNIEXPORT jstring JNICALL Java_app_organicmaps_sdk_location_TrackRecorder_nativeRideMap(
    JNIEnv * env, jclass, jdouble west, jdouble south, jdouble east, jdouble north, jint token)
{
  // Android can recreate the ride screen after killing the process, before the core exists.
  // frm() dereferences g_framework, so check g_framework itself and report "no map details".
  if (!g_framework) return nullptr;
  auto * framework = frm();
  if (!framework) return nullptr;
  auto const result = MakeMapPreview(*framework, west, south, east, north, token);
  return result.empty() ? nullptr : jni::ToJavaString(env, result);
}

JNIEXPORT jdoubleArray JNICALL Java_app_organicmaps_sdk_location_TrackRecorder_nativeRideSamples(JNIEnv * env, jclass, jlong id)
{
  // Same restore case as nativeRideMap: without the core there is no saved track to read, and
  // calling frm() would dereference a null g_framework. Java treats null as "no ride samples".
  if (!g_framework || !frm())
    return nullptr;
  auto const * track = frm()->GetBookmarkManager().GetTrack(static_cast<kml::TrackId>(id));
  if (!track)
    return nullptr;
  auto const & geometry = track->GetData().m_geometry;
  std::vector<jdouble> samples;
  for (size_t i = 0; i < geometry.m_lines.size(); ++i)
  {
    auto const & line = geometry.m_lines[i];
    bool const timed = i < geometry.m_timestamps.size() && geometry.m_timestamps[i].size() == line.size();
    for (size_t j = 0; j < line.size(); ++j)
    {
      auto const ll = mercator::ToLatLon(line[j].GetPoint());
      samples.insert(samples.end(), {ll.m_lat, ll.m_lon, timed ? geometry.m_timestamps[i][j] : 0.0,
                                     static_cast<double>(i)});
    }
  }
  auto array = env->NewDoubleArray(static_cast<jsize>(samples.size()));
  if (array && !samples.empty())
    env->SetDoubleArrayRegion(array, 0, static_cast<jsize>(samples.size()), samples.data());
  return array;
}

JNIEXPORT jboolean JNICALL Java_app_organicmaps_sdk_location_TrackRecorder_nativeIsTrackRecordingEmpty(JNIEnv * env,
                                                                                                       jclass clazz)
{
  return frm()->IsTrackRecordingEmpty();
}

JNIEXPORT jboolean JNICALL Java_app_organicmaps_sdk_location_TrackRecorder_nativeIsTrackRecordingEnabled(JNIEnv * env,
                                                                                                         jclass clazz)
{
  return frm()->IsTrackRecordingEnabled();
}
}

<div align="center">
<h1>Lakbay</h1>
<p><strong>Free, offline-first Android navigation app for the Philippines.</strong></p>
<p><code>app.lakbay</code> · Built for riders, drivers, cyclists, and walkers</p>
</div>

---

## Key Features

- **Offline maps & routing:** Download regions (e.g., Manila / Philippines) and browse, search, plan routes, and navigate with voice guidance offline.
- **Car, Motorcycle & Bicycle profiles:** Separate saved route preferences for each mode (ferries, road surfaces, freeways, tolls, and stairs). Motorcycle mode penalizes rough surfaces more heavily than car mode.
- **Offline route choices:** Quickly switch between **Usual route**, **No freeways**, **No tolls**, **No unpaved roads**, and **No stairs** for the current trip without changing saved defaults.
- **When you leave the route:** Choose **Ask me** (15 s countdown), **Find a new route**, or **Back to where I left** (within 5 km).
- **Traffic in Google Maps:** One-tap handoff to view live traffic for your destination and stops in Google Maps (Car and Motorcycle modes).
- **Trip pace & spoken trip status:** Set a steady cruising speed for a pace-based ETA estimate and optional automatic spoken status updates every 5, 10, or 15 minutes.
- **I parked here:** Save your parked Car, Motorcycle, Bicycle, or Other spot in a dedicated **Parking** bookmark list and route back to it offline.
- **Offline ride summary:** Automatic 1 km laps, stop detection, spoken recap, and shareable 1080 × 1350 PNG summary cards.
- **Philippine conditions & map layers:** Offline elevation contours plus an online traffic & weather view (Waze Live Map + Open-Meteo).
- **Screen & appearance:** Keep screen on during navigation (on by default) and **Light**, **Dark**, or **System default** themes.

---

## Documentation

- [LAKBAY.md](LAKBAY.md) — Full feature guide, local preview build, and phone verification checklist
- [docs/LAKBAY-START-HERE.md](docs/LAKBAY-START-HERE.md) — Owner's step-by-step guide
- [docs/LAKBAY-HANDOFF.md](docs/LAKBAY-HANDOFF.md) — Technical handoff & build notes

---

## Build the APK with GitHub Actions

1. Open the **Actions** tab in this repository.
2. Select **Lakbay Android Build**.
3. Click **Run workflow** on branch `main`.
4. Download the `lakbay-WebRelease` (arm64) or `lakbay-FdroidDebug` (arm32) APK from the completed run's **Artifacts**.

## Build Locally

Requires JDK 21, Android SDK 36, Android NDK `28.2.13676358`, CMake 3.22.1+, and Python 3 (Linux / macOS / WSL2 Ubuntu recommended):

```sh
./configure.sh
cd android
./gradlew -Parm64 assembleWebRelease
```

The APK is output under `android/app/build/outputs/apk/web/release/`.

---

## Attribution & License

Lakbay is a fork of [CoMaps](https://codeberg.org/comaps/comaps) (`v2026.11.07-16`) and uses [OpenStreetMap](https://www.openstreetmap.org/copyright) data. See [LICENSE](LICENSE), [NOTICE](NOTICE), and [data/copyright.html](data/copyright.html) for details.

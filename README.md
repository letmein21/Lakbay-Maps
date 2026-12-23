<div align="center">

<img src="docs/lakbay/banner.svg" alt="Lakbay — Navigate the Philippines Offline" width="100%"/>

<br/>

<p>
  <img src="https://img.shields.io/badge/Platform-Android%20(ARM64%20%7C%20ARM32)-1E4D57?style=for-the-badge" alt="Platform Android"/>
  <img src="https://img.shields.io/badge/App%20ID-app.lakbay-F5B44C?style=for-the-badge" alt="App ID app.lakbay"/>
  <img src="https://img.shields.io/badge/Mode-Offline--First-1E4D57?style=for-the-badge" alt="Offline-First"/>
  <img src="https://img.shields.io/badge/License-Apache--2.0-1E4D57?style=for-the-badge" alt="License Apache-2.0"/>
</p>

<p>
  <a href="#why-choose-lakbay">Benefits</a> ·
  <a href="#features">Features</a> ·
  <a href="#roadmap">Roadmap</a> ·
  <a href="#build-the-apk">Build APK</a> ·
  <a href="LAKBAY.md">User Guide</a>
</p>

</div>

---

## Why Choose Lakbay

- **Zero-signal reliability** — Built for provincial rides, mountain passes, and dead zones. Once you download a region map, browsing, search, routing, and voice guidance run **100% on your device**.
- **Made for riders & local roads** — Dedicated **Motorcycle**, **Car**, and **Bicycle** profiles remember separate road preferences. One tap switches between **Usual route**, **No freeways**, **No tolls**, **No unpaved roads**, or **No stairs** for the current trip.
- **Safer, hands-free rerouting** — When you miss a turn, choose **Ask me** (15-second auto-timeout so you don't touch your phone while riding), **Find a new route**, or **Back to where I left** (within 5 km).
- **Private & zero-bloat** — No ads, no forced account sign-in, and no background tracking.
- **Shareable offline ride logs** — Automatic 1 km lap splits, stop detection, spoken recap, and crisp **1080 × 1350 PNG** ride summary cards generated completely offline.

---

## Features

| Feature | What It Does |
|---|---|
| **Offline Maps & Guidance** | Regional map downloads (e.g. Manila / Philippines), offline search, and turn-by-turn TTS voice guidance |
| **Motorcycle & Car Profiles** | Separate saved preferences (ferries, road surfaces, freeways, tolls); Motorcycle penalizes rough roads more than Car |
| **Route Choices** | Up to 3 offline alternatives per trip without overwriting your saved defaults |
| **Leaving the Route** | **Ask me** (15 s countdown), **Find a new route**, or **Back to where I left** |
| **Trip Pace & Spoken Status** | Steady cruising-speed ETA estimate plus optional spoken updates every 5, 10, or 15 min |
| **I Parked Here** | One-tap parking pin (Car, Motorcycle, Bicycle, or Other) in a dedicated **Parking** list |
| **Offline Ride Summary** | 1 km lap times, stop markers, **Find lap**, **Read aloud**, and multi-page PNG Save/Share |
| **Traffic in Google Maps** | Optional one-tap handoff to view live traffic for your destination and stops (Car & Motorcycle) |
| **PH Traffic & Weather Layer** | Optional online view powered by Waze Live Map and Open-Meteo alongside offline elevation contours |
| **Screen & Appearance** | Keep screen on during navigation (default on) + **Light**, **Dark**, and **System default** themes |

---

## Roadmap

Original Lakbay features planned next:

- [ ] **PH Rider Essentials (Offline)** — Quick presets for gas stations, vulcanizing/repair shops, hospitals, and rest stops
- [ ] **Fuel & Toll Estimator** — Offline trip cost estimate based on saved km/L and fuel price
- [ ] **Ride Readiness Banner** — Pre-ride rain/wind summary paired with your route ETA
- [ ] **Offline Emergency SOS Card** — One-tap GPS coordinates (lat/lon + Plus Code) and saved emergency contact
- [ ] **Filipino / Taglish UI & Prompts** — Localized interface text for Lakbay's custom screens
- [ ] **Ride Summary Card Themes** — Story (9:16) and Feed (4:5) export templates

---

## Build the APK

### Option 1: GitHub Actions (Recommended)
1. Open the **Actions** tab in this repository.
2. Select **Lakbay Android Build**.
3. Click **Run workflow** on branch `main`.
4. Download `lakbay-WebRelease` (arm64) or `lakbay-FdroidDebug` (arm32) under **Artifacts**.

### Option 2: Local Build
Requires JDK 21, Android SDK 36, Android NDK `28.2.13676358`, CMake 3.22.1+, and Python 3 (Ubuntu / WSL2 / macOS recommended):

```sh
./configure.sh
cd android
./gradlew -Parm64 assembleWebRelease
```

The APK is output to `android/app/build/outputs/apk/web/release/`.

---

## Documentation

- [LAKBAY.md](LAKBAY.md) — Full feature guide and phone verification checklist
- [docs/LAKBAY-START-HERE.md](docs/LAKBAY-START-HERE.md) — Owner's step-by-step setup guide
- [docs/LAKBAY-HANDOFF.md](docs/LAKBAY-HANDOFF.md) — Technical handoff and build notes
- [CONTRIBUTING.md](CONTRIBUTING.md) · [SECURITY.md](SECURITY.md)

---

<sub>Open-source notice: Lakbay builds on [CoMaps](https://codeberg.org/comaps/comaps) (`v2026.11.07-16`) and [OpenStreetMap](https://www.openstreetmap.org/copyright) data under the [Apache-2.0 License](LICENSE). See [NOTICE](NOTICE) and [data/copyright.html](data/copyright.html).</sub>

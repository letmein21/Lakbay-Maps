# Lakbay handoff: from source zip to APK

Read this first if you are an assistant (Codex, Claude or similar) or a developer continuing Lakbay on a new computer. It explains what Lakbay is, how to rebuild the full source from the backup zip, how to build the APK, and what to check.

## What Lakbay is

Lakbay is a free, offline Android navigation app for the Philippines. It is a fork of **CoMaps v2026.11.07-16** (commit `fd11cc6`), an open-source offline maps app based on OpenStreetMap. The user decided to keep it on CoMaps and not rewrite it in Flutter or another framework.

- **Languages:** C++ for the map and routing engine (`libs/`), Java for the Android app (`android/`), XML for Android layouts and resources, JavaScript/HTML/CSS for the Ride Summary screen (`android/app/src/main/assets/ride/`). Python is only used by tools. The iOS code (`iphone/`) is not used.
- **Features and phone checks:** see `LAKBAY.md` in the project root.
- **Status when handed off:** every Lakbay change was reviewed by reading only. **It has never been compiled or run.** Expect to fix some build errors first.

## 1. Rebuild the full source

The backup zip (`Lakbay-source-changes.zip`) holds `lakbay-changes.patch` with every change against the base release, plus the changed files under `files/`.

```sh
git clone --depth 1 --branch v2026.11.07-16 https://codeberg.org/comaps/comaps.git lakbay
cd lakbay
git apply --whitespace=nowarn /path/to/lakbay-changes.patch
git submodule update --init --recursive --depth 1
```

If `git apply` reports a conflict, the patch was made against a different base: check that you cloned tag `v2026.11.07-16`. The `files/` folder holds the same files as plain copies.

## 2. Install the build tools

Linux (Ubuntu) is the easiest. Windows works through WSL. You need about **30 GB** free.

- JDK 21
- Android SDK platform 36 and build tools (Android Studio's SDK Manager, or Google's command-line `sdkmanager`)
- Android NDK **28.2.13676358**
- CMake **3.22.1** or newer (from the SDK Manager)
- Python 3
- For `configure.sh` on Ubuntu or Debian (WSL users run the same command in the Ubuntu window). This is the full list from `docs/INSTALL.md`; the X11 packages (`libxrandr-dev` and the others) are needed by GLFW, so don't leave them out:
  `sudo apt install build-essential cmake qt6-base-dev qt6-svg-dev qt6-positioning-dev libicu-dev libfreetype-dev libharfbuzz-dev libxrandr-dev libxinerama-dev libxcursor-dev libxi-dev optipng python3-venv ninja-build jq curl python3-pip python-is-python3`

`docs/INSTALL.md` has the full upstream instructions.

## 3. Build the APK

```sh
./configure.sh            # generates map symbols (including the new car and motorcycle pins), styles and strings
cd android
./gradlew -Parm64 assembleWebRelease
```

The APK is written under `android/app/build/outputs/apk/web/release/`. Without a release signing key, preview builds use the build machine's debug key. Keep one persistent private signing key if the app will be updated later under the same app ID (`app.lakbay`).

**Run the tests too.** Each part was reviewed by reading, so these are the first real checks:

- C++ routing tests: build the desktop targets with CMake (see `docs/INSTALL.md`) and run `routing_tests`, including `routing_options_tests.cpp` and `profile_route_choice_test.cpp`.
- Ride Summary tests (Node.js 18 or newer): `node --test tools/tests/` from the project root.

## 4. Where build errors are most likely

These changes were never compiled. Check them first when the build fails:

| Area | Files |
|---|---|
| Route choices worker, rejoin, leave-route action | `libs/map/routing_manager.{hpp,cpp}` |
| Exact-point rejoin, trip-only avoid options | `libs/routing/index_router.{hpp,cpp}`, `router.hpp`, `async_router.{hpp,cpp}`, `routing_session.{hpp,cpp}`, `routing_options.{hpp,cpp}` |
| JNI bridges | `android/sdk/src/main/cpp/app/organicmaps/sdk/Framework.cpp`, `.../bookmarks/data/BookmarkManager.cpp` |
| New bookmark icons Car and Motorcycle | `libs/kml/types.hpp`, `libs/map/bookmark.cpp`, `data/styles/default/{light,dark}/symbols/bookmark-{car,motorcycle}-m.svg` |
| Android screens | `NavMenu.java`, `RouteChoicesBottomSheet.java`, `GoogleMapsTraffic.java`, `TripPace*.java`, `parking/*.java`, `RoutingBottomMenuController.java`, `NavigationSettingsFragment.java` and their layouts |

Fix the code; don't remove features to make the build pass. After each fix, rebuild and rerun the tests.

## 5. Optional: your own GitHub repository

The user plans to continue in a **private repository on their own GitHub account**.

- Never push to the upstream CoMaps repository (`codeberg.org/comaps/comaps` or `github.com/comaps/comaps`).
- The base clone is shallow, so GitHub may refuse it. Start the new repository from a single fresh commit of the patched tree:
  ```sh
  git checkout --orphan lakbay-main
  git add -A
  git commit -m "Lakbay: CoMaps v2026.11.07-16 with Lakbay changes"
  git remote add lakbay https://github.com/<your-account>/<your-repo>.git
  git push lakbay lakbay-main
  ```
- Submodule URLs are already absolute in this patch: `.gitmodules` points `tools/kothic`, `3party/protobuf/protobuf` and `3party/just_gtfs` at `https://codeberg.org/comaps/<name>.git`. Upstream used relative URLs (`../kothic.git`), which in your own repository would resolve to `github.com/<your-account>/kothic.git` and make submodule checkout fail. Nothing to do here; just don't change them back.
- The workflow **Lakbay Android Build** (`.github/workflows/android-check.yaml`) runs on demand from the repository's **Actions** tab. It builds `WebRelease` (arm64) and `FdroidDebug` (arm32) APKs and uploads them as artifacts named `lakbay-WebRelease` and `lakbay-FdroidDebug`.

## 6. Check on a phone

Follow **Verify offline navigation** and the feature checklist after it in `LAKBAY.md`: route choices, leaving the route (Ask me, Back to where I left, New route), Traffic in Google Maps, Trip pace and the spoken trip status, I parked here, Ride Summary, Light/Dark/System appearance, and landscape on the route planning panel.

## Known gaps to keep in mind

- New interface texts are in English only.
- "Back to where I left" can pick the wrong pass when a route goes through the same spot twice.
- The route progress bar can be slightly off after a reroute.
- If a route choice fails while planning (not while navigating), it stays selected until **Usual route** is chosen.
- An imported bookmark file that contains another Lakbay parking list may be taken as the active one.
- In Dark appearance the selected travel-mode icon on the route options screen has low contrast.

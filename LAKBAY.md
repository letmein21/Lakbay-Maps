# Lakbay for Android

Lakbay is a free Android navigation app based on [CoMaps v2026.11.07-16](https://codeberg.org/comaps/comaps/releases/tag/v2026.11.07-16). It has its own launcher identity and uses the CoMaps offline map and routing engine with [OpenStreetMap data](https://www.openstreetmap.org/copyright).

The Android app ID for the direct-install build is `app.lakbay`. Maps are downloaded by region. Once a region is downloaded, map browsing, search, route calculation, and turn-by-turn guidance run on the device. Voice guidance depends on a compatible Android text-to-speech engine and a downloaded voice for offline use.

## Route preferences

Choose **Car**, **Motorcycle**, or **Bicycle** in the route planner, then open the route settings for that mode. Each profile remembers its own choices. Car and Motorcycle offer ferries, road surfaces, freeways, and tolls. Bicycle offers ferries, road surfaces, stairs, and tolls. To select a surface preference, turn on **Avoid paved roads** or **Avoid unpaved roads**. With both off, either surface is eligible.

Motorcycle mode uses the downloaded motor-road network and gives rough surfaces a higher routing cost than car mode. Motorcycle-only access rules and engine-size limits may be missing from those maps. Bicycle mode uses the cycling network and its access rules.

## Route choices

After a route is built, tap the **Route choices** button (two branching arrows) beside **Start**. While navigating, open the panel at the bottom and tap **Route choices**. Lakbay lists up to three routes for the same stops, each with travel time, distance and the main road:

- Car and Motorcycle: **Usual route**, **No freeways**, and **No tolls**.
- Bicycle and Walking: **Usual route**, **No unpaved roads**, and **No stairs**.

**Usual route** follows your saved route options. A choice that is already on in your options, or that gives the same route, isn't listed again. Picking a choice applies to this trip only and leaves your saved route options unchanged. While navigating, Lakbay reroutes from your current position. Closing the route or changing the travel mode returns to the usual route. Route choices are calculated offline from the downloaded maps.

## Leaving the route

**Settings → Navigation → When you leave the route** sets what happens after a missed turn:

- **Ask me** (the default): the navigation panel shows **Back to where I left** and **New route**. If neither is tapped within 15 seconds, Lakbay finds a new route once you're moving, so nobody has to touch the phone while driving.
- **Find a new route**: Lakbay reroutes from your position right away and may join your old route ahead.
- **Back to where I left**: Lakbay leads you back to the point where you left the route, then continues the original route from there.

**Back to where I left** works when that point is within 5 km. If no way back is found, Lakbay builds a new route instead.

## Traffic in Google Maps

Lakbay's routes come from the offline maps and don't use live traffic. In Car and Motorcycle mode, the **Traffic in Google Maps** button (traffic light) beside **Start**, or in the navigation panel, opens your destination and up to three remaining stops in Google Maps. Google Maps shows live traffic there; Lakbay's own route and guidance don't change. If Google Maps isn't installed, the link opens in a web browser. Tapping the button sends the destination and stops to Google.

## Trip pace and spoken trip status

In the navigation panel, **Trip pace** sets a steady speed, such as 50 km/h. The panel then shows when you'd arrive at that speed, for example "At 50 km/h: arrive 3:52 PM, 1 h 12 min left". This is an estimate along the remaining route distance; the arrival time above it still comes from the route. Where the speed limit is known and lower than your pace, the line says so. Lakbay never suggests driving faster than the limit.

**Speak trip status** reads the arrival time, the distance left, your current speed and, when set, the pace arrival time. **Speak trip status automatically** repeats it every 5, 10 or 15 minutes. It waits while a turn is less than 300 m away, and it also plays with the screen off and on Android Auto. It uses the voice instructions voice, so voice instructions need to be on.

## I parked here

Open the main menu and tap **I parked here**, then choose **Car**, **Motorcycle**, **Bicycle** or **Other**. Lakbay saves your current location as a red bookmark with that vehicle's icon in a bookmark list called **Parking**. Saving again replaces the previous spot. **Find my parked vehicle** in the main menu shows the spot on the map; from its place page, **Route to** leads you back. The spot works offline and is kept, exported and synced like any other bookmark.

## Screen and appearance

**Settings → Power → Keep the screen on during navigation** is on by default. While turn-by-turn navigation is active and Lakbay is on screen, the display stays awake. Android's normal screen timeout returns when navigation ends, when Lakbay goes to the background, or when the setting is off. Locking the phone still follows Android's own settings. The separate **Keep the screen on** setting keeps the screen awake whenever the map is visible.

**Settings → Interface → Appearance** offers **Light**, **Dark**, and **System default**. System default follows Android's dark theme setting and updates when that setting changes. The choice applies to the map, navigation, settings, and the on-screen ride summary, and Lakbay remembers it after relaunch. Changing it during a ride keeps the active route and track recording. Saved and shared ride pictures always use the light design. **Auto**, which switches at sunrise and sunset, and **Auto in navigation** remain available for riders who used them before.

## Offline ride summary

The first saved or shared picture uses the same offline streets, place labels, and GPS trace as the on-screen summary. With partial map coverage it includes the available detail. If the region is missing, it shows the recorded route.

The ride card shows the saved track name and the recorded date when available. Tap the stop count and choose a stop to locate it on the route. Swipe to browse laps, or tap **Find lap** to enter a number or jump to the last lap. The three-dot menu at the top keeps **Read aloud**, **Save** and **Share** accessible while scrolling. Tap **Map** for the full route.

Save a track recording to open its summary, or choose **Ride summary** from a saved track's menu. Lakbay estimates moving time and stops from GPS samples and calculates automatic one-kilometer lap times, including the final partial lap. **Read aloud** uses an installed offline English voice. The 1080 × 1350 PNG cover includes the route, distance, moving time, stops, recorded time, and up to six lap times. Longer rides include numbered continuation pictures with up to 30 laps each. **Save image** lets you choose a filename for one picture or a destination folder for multiple pictures. **Share image** opens the Android share sheet with the pages in lap order. Creating the picture works offline. Posting it depends on the selected social app.

## Map layers and Philippine conditions

Open **Map Layers → Elevation contours** for offline elevation lines in regions and zoom levels with contour data. **Map Layers → Philippine traffic and weather** opens an online view for the selected Philippine map location or a city preset. Waze supplies the traffic map and Open-Meteo supplies the current temperature, precipitation, wind, and model timestamp. The offline route planner uses the downloaded road network. Traffic in this view does not change route calculations.

The conditions view requires no account or API key. Opening it sends the selected area to the providers. The weather integration uses [Open-Meteo's free, rate-limited non-commercial service](https://open-meteo.com/en/terms). The traffic map uses the [Waze Live Map embed](https://developers.google.com/waze/iframe).

## Build a local preview

Use a machine with at least 30 GB of free space and the [CoMaps Android prerequisites](docs/INSTALL.md), including JDK 21, Android SDK 36, Android NDK 28.2.13676358, CMake 3.22.1 or later, and Python 3. The commands below run from the project root on Linux or macOS.

```sh
git submodule update --init --recursive --depth 1
cd android
./gradlew -Parm64 assembleWebRelease
```

The APK lands under `android/app/build/outputs/apk/web/release/`. On a repository hosted on GitHub, the manually triggered **Lakbay Android Build** workflow can also create the `lakbay-WebRelease` artifact. Preview builds use the build machine's debug signing key if a release key is absent. A private, persistent signing key is required for distributing upgrades under the same Android app ID.

## Verify offline navigation

1. Install the preview on an ARM64 Android device and grant precise location access.
2. Connect to Wi-Fi, open **Download Maps**, and download a region. For example, choose the Manila map under Philippines. For voice guidance, make sure an on-device text-to-speech voice is installed.
3. Turn on airplane mode and leave device location enabled. Browse the downloaded map and search for a place inside the region.
4. Plan a route contained within the downloaded map, select a travel mode, and start navigation. Confirm the route and next turn appear without data service. Check voice on a safe walk or with a test location feed.
5. Stop navigation and confirm the app returns to map browsing.

Then check the features that have not yet run on a phone:

- **Route choices:** build a car route with a freeway or toll road, open **Route choices**, pick **No tolls**, and confirm the route changes while **Settings → Route options** stays unchanged. Repeat while navigating.
- **Leaving the route:** with **Ask me**, miss a turn on purpose in a safe place. Confirm the two buttons and the countdown appear, **Back to where I left** returns to the missed point, and after 15 seconds without a tap a new route is built.
- **Traffic in Google Maps:** in Car mode, tap the traffic button with and without Google Maps installed.
- **Trip pace:** set 50 km/h, check the arrival line, tap **Speak trip status**, and set it to speak every 5 minutes with the screen off.
- **I parked here:** save a Motorcycle spot, add an ordinary bookmark, save a second spot, and confirm only the first spot was replaced. Check both pins on the map in Light and Dark.
- **Landscape:** rotate the phone on the route planning panel.

Map downloads use the default CoMaps infrastructure. The upstream map downloader can also be configured with a compatible map server. See [CoMaps map hosting](https://www.comaps.app/support/how-can-i-host-a-custom-map-server-for-downloads/) for setup. See [LICENSE](LICENSE), [NOTICE](NOTICE), and [map credits](data/copyright.html) for attribution.

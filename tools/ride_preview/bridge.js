'use strict';
// Desktop stand-in for RideSummaryActivity's `Ride` JavaScript interface. It mirrors the Java side:
// the same method names and return values, the same onPageFinished order (theme, then showRide, then
// places), the same map reply shape, and the same picture paging rules. The ride and the street map
// are generated sample data. The real app reads them from the saved track and downloaded maps.
(() => {
  const query = new URLSearchParams(location.search);
  let dark = query.get('theme') === 'dark';
  const log = (...parts) => {
    (window.__rideLog ||= []).push(parts.map(String).join(' '));
    console.log('[Ride]', ...parts);
  };

  // A ~10 km loop around Quezon City, sampled every 2 s, with three stops.
  const waypoints = [[14.6517,121.0493],[14.6575,121.0560],[14.6566,121.0660],[14.6480,121.0725],[14.6370,121.0660],
                     [14.6290,121.0530],[14.6330,121.0420],[14.6440,121.0410],[14.6512,121.0488]];
  const rad = Math.PI / 180;
  const distance = (a, b) => 6371000 * Math.hypot((b[0] - a[0]) * rad, (b[1] - a[1]) * rad * Math.cos((a[0] + b[0]) / 2 * rad));
  const legs = [];
  let total = 0;
  for (let i = 1; i < waypoints.length; i++) {
    const len = distance(waypoints[i - 1], waypoints[i]);
    legs.push({a: waypoints[i - 1], b: waypoints[i], from: total, len});
    total += len;
  }
  const at = m => {
    const leg = legs.find(l => m <= l.from + l.len) || legs[legs.length - 1];
    const f = Math.min(1, Math.max(0, (m - leg.from) / leg.len));
    return [leg.a[0] + (leg.b[0] - leg.a[0]) * f, leg.a[1] + (leg.b[1] - leg.a[1]) * f];
  };
  function sampleRide() {
    const stops = [{m: 2300, s: 48}, {m: 5150, s: 86}, {m: 8050, s: 22}];
    const samples = [];
    let t = Date.UTC(2026, 10, 28, 22, 12, 5) / 1000, m = 0, k = 0; // 29 Nov 2026, 06:12 in Manila
    const push = (p, jitter) => {
      samples.push(+(p[0] + jitter * Math.sin(k * 1.7) * 4e-6).toFixed(7), +(p[1] + jitter * Math.cos(k * 1.3) * 4e-6).toFixed(7), t, 0);
      k++;
    };
    while (m < total) {
      push(at(m), 1);
      const stop = stops.find(s => !s.done && m >= s.m);
      if (stop) {
        stop.done = true;
        for (let held = 0; held < stop.s; held += 2) { t += 2; push(at(m), 2); }
      }
      m += 2 * (5.2 + 1.3 * Math.sin(m / 700) + 0.5 * Math.sin(m / 97));
      t += 2;
    }
    push(at(total), 0);
    return samples;
  }

  // Sample street map in the shape TrackRecorder.nativeRideMap returns: points are lon,lat pairs.
  const roadNames = ['Elliptical Road', 'Commonwealth Avenue', 'C. P. Garcia Avenue', 'Katipunan Avenue', 'Aurora Boulevard',
                     'Kamias Road', 'Timog Avenue', 'East Avenue'];
  function sampleMap(west, south, east, north, token) {
    const coverage = query.get('map') || 'available';
    const features = [];
    const ll = ([lat, lon]) => [lon, lat];
    for (let lat = Math.ceil(south / .0028) * .0028; lat < north; lat += .0028) {
      const points = [];
      for (let lon = west; lon <= east + .002; lon += .002) points.push(lon, lat + .00035 * Math.sin(lon * 900));
      features.push({kind: 'road', points});
    }
    for (let lon = Math.ceil(west / .0031) * .0031; lon < east; lon += .0031) {
      const points = [];
      for (let lat = south; lat <= north + .002; lat += .002) points.push(lon + .0004 * Math.sin(lat * 700), lat);
      features.push({kind: 'road', points});
    }
    legs.forEach((leg, i) => {
      const dx = leg.b[0] - leg.a[0], dy = leg.b[1] - leg.a[1];
      const from = [leg.a[0] - dx * .35, leg.a[1] - dy * .35], to = [leg.b[0] + dx * .35, leg.b[1] + dy * .35];
      features.push({kind: 'major', name: roadNames[i], points: [...ll(from), ...ll(leg.a), ...ll(leg.b), ...ll(to)]});
    });
    const park = (lat, lon, r) => {
      const ring = [];
      for (let i = 0; i <= 24; i++) ring.push([lon + r * Math.cos(i / 24 * 2 * Math.PI) * 1.03, lat + r * Math.sin(i / 24 * 2 * Math.PI)]);
      const triangles = [];
      for (let i = 0; i < 24; i++) triangles.push(lon, lat, ...ring[i], ...ring[i + 1]);
      return {kind: 'park', points: triangles};
    };
    features.push(park(14.6517, 121.0493, .0026), park(14.6560, 121.0645, .0034));
    const river = [];
    for (let lon = west; lon <= east; lon += .0015) river.push(lon, south + (north - south) * .12 + .0016 * Math.sin(lon * 400));
    features.push({kind: 'river', points: river});
    features.push({kind: 'rail', points: [west, north - .004, east, north - .009]});
    for (const [name, lat, lon, rank] of [['Diliman', 14.6560, 121.0590, 10], ['Teachers Village', 14.6440, 121.0590, 14],
                                          ['Kamuning', 14.6320, 121.0430, 14], ['Cubao', 14.6250, 121.0560, 10]])
      features.push({kind: 'place', name, rank, points: [lon, lat]});
    return {token, coverage, features: coverage === 'none' ? [] : features,
            attribution: 'Preview sample map · not real map data'};
  }

  // Picture paging follows RideSummaryActivity.Actions.picturePage().
  let staging = null, nextPage = 0;
  function deliver(action, pages) {
    log('deliver', action, pages.length + ' page(s)');
    window.__lastExport = {action, pages};
    const open = indexedDB.open('ride-preview', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('export');
    open.onsuccess = () => open.result.transaction('export', 'readwrite').objectStore('export').put({action, pages}, 'last');
  }

  window.Ride = {
    isDarkTheme: () => dark,
    setRideOptionsOpen: open => log('setRideOptionsOpen', open),
    close: () => log('close'),
    requestMap: (west, south, east, north, token) => {
      log('requestMap', token);
      setTimeout(() => window.showRideMap(sampleMap(west, south, east, north, token)), 120);
    },
    openMap: () => log('openMap'),
    read: recap => log('read', recap),
    cancelPictures: () => { log('cancelPictures'); staging = null; },
    picturePage: (action, page, count, png) => {
      if ((action !== 'save' && action !== 'share') || page < 0 || page >= count) return false;
      if (page === 0) { staging = []; nextPage = 0; }
      if (!staging || page !== nextPage || !png) return false;
      staging.push(png);
      if (++nextPage === count) { const pages = staging; staging = null; deliver(action, pages); }
      return true;
    },
  };

  // Same steps as RideSummaryActivity.onConfigurationChanged() when the app theme changes.
  window.__setAppTheme = next => {
    if (next === dark) return;
    dark = next;
    log('theme', dark ? 'dark' : 'light');
    typeof setRideTheme === 'function' && setRideTheme(dark);
  };

  // Same order as onPageFinished(): theme, ride, then the offline start and end addresses.
  addEventListener('load', () => {
    setRideTheme(dark);
    if (query.get('ride') === 'empty') { showRide([], {}); return; }
    showRide(sampleRide(), {}, 'Sample ride (preview data)');
    setTimeout(() => window.showRidePlaces({start: 'Quezon Memorial Circle, Quezon City', end: 'Quezon Memorial Circle, Quezon City'}), 200);
  });
})();

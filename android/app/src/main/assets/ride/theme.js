'use strict';
// Runs before the page paints so the summary opens in the app's current theme without a flash.
try {
  if (window.Ride && Ride.isDarkTheme()) document.documentElement.dataset.theme = 'dark';
} catch {}

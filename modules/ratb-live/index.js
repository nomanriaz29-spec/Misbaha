// Next-prayer Live Activity (iOS 16.2+). null when the native module isn't in the build
// (Android, Expo Go, tests), so callers just skip it.
let native = null;
try {
  native = require('expo-modules-core').requireOptionalNativeModule('RatbLive');
} catch (e) {
  native = null;
}

export const liveSupported = () => {
  try { return !!native?.isSupported?.(); } catch (e) { return false; }
};

// Starts the countdown now if a prayer is within `lead` seconds, otherwise ends it.
export async function syncLive(enabled, times, names, next, now, rtl, lead) {
  if (!native?.sync) return;
  try { await native.sync(enabled, times, names, next, now, rtl, lead); } catch (e) {}
}

// The app is going to the background: the countdown keeps going on the Lock Screen and ends by itself
// 5 minutes after the prayer.
export async function handOverLive() {
  if (!native?.handOver) return;
  try { await native.handOver(); } catch (e) {}
}

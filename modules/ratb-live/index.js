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

export async function syncLive(enabled, place, times, names, next, rtl) {
  if (!native?.sync) return;
  try { await native.sync(enabled, place, times, names, next, rtl); } catch (e) {}
}

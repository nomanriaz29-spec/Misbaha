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

// iOS 17.2+: the server can start the countdown with a push while the app is closed.
export const livePushSupported = () => {
  try { return !!native?.pushSupported?.(); } catch (e) { return false; }
};

// Starts the countdown now if a prayer is within `lead` seconds, otherwise ends it.
export async function syncLive(enabled, times, names, next, now, rtl, lead) {
  if (!native?.sync) return;
  try { await native.sync(enabled, times, names, next, now, rtl, lead); } catch (e) {}
}

// Hands the coming prayer times to the push server (or tells it to stop).
export async function scheduleLive(enabled, server, key, body) {
  if (!native?.schedule) return;
  try { await native.schedule(enabled, server, key, body); } catch (e) {}
}

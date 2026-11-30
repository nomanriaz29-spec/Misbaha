// Pocket mode: count with the volume buttons (Android and iPhone). Only switched on while pocket
// mode is open. Does nothing in builds without the module (Expo Go, tests, older builds).
let native = null;
try {
  native = require('expo-modules-core').requireOptionalNativeModule('RatbKeys');
} catch (e) {
  native = null;
}

export const hasVolumeCounting = () => !!native?.setVolumeCounting;

// Starts catching volume presses; returns a function that stops.
export function startVolumeCounting(onPress) {
  if (!native?.setVolumeCounting) return () => {};
  let sub = null;
  try {
    sub = native.addListener('onVolumeKey', (e) => onPress(!!e?.up));
    native.setVolumeCounting(true);
  } catch (e) {}
  return () => {
    try { native.setVolumeCounting(false); } catch (e) {}
    try { sub?.remove(); } catch (e) {}
  };
}

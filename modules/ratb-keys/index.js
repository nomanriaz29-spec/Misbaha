// Android: count with the volume buttons in pocket mode. Does nothing on iPhone
// (Apple doesn't allow apps to repurpose the volume buttons) or in builds without the module.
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

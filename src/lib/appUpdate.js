import { Platform, Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import app from '../../app.json';

// Tells people when a newer Ratb is out and sends them to the store.
// iPhone: the App Store's own lookup says which version is live, so nothing needs publishing.
// Android (and as a fallback): docs/app-version.json on GitHub Pages, edited when a release goes live.
// Small JS-only fixes arrive by themselves through expo-updates; when one has downloaded, the app
// offers a restart so it applies straight away instead of on the next launch.

export const CURRENT = app.expo.version;
const IOS_ID = '6832455721';
const PACKAGE = 'com.nomanriaz.misbaha';
export const STORE_URL = Platform.OS === 'ios'
  ? `itms-apps://apps.apple.com/app/id${IOS_ID}`
  : `market://details?id=${PACKAGE}`;
const STORE_WEB = Platform.OS === 'ios'
  ? `https://apps.apple.com/app/id${IOS_ID}`
  : `https://play.google.com/store/apps/details?id=${PACKAGE}`;
const FEED = 'https://nomanriaz29-spec.github.io/Misbaha/app-version.json';
const KEY = 'ratb.updatePrompt'; // { later: { [version]: timestamp } }
const ASK_AGAIN = 2 * 86400000; // "Later" waits two days before asking about the same version again

// 1.0.10 > 1.0.9; anything that isn't a version counts as 0.
export function newer(a, b) {
  const pa = String(a || '').split('.').map((x) => parseInt(x, 10) || 0);
  const pb = String(b || '').split('.').map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  }
  return false;
}

async function getJson(url, ms = 6000) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), ms) : null;
  try {
    const r = await fetch(url, { signal: ctrl?.signal, headers: { 'Cache-Control': 'no-cache' } });
    return r.ok ? await r.json() : null;
  } catch (e) {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// The newest version in the store for this phone, with optional notes and a forced flag.
export async function latestStoreVersion() {
  const feed = await getJson(FEED + '?t=' + Date.now());
  const entry = feed?.[Platform.OS] || null;
  let latest = entry?.latest || null;
  if (Platform.OS === 'ios') {
    const look = await getJson(`https://itunes.apple.com/lookup?id=${IOS_ID}&t=${Date.now()}`);
    const live = look?.results?.[0]?.version;
    if (live && (!latest || newer(live, latest))) latest = live;
  }
  return latest ? { latest, minimum: entry?.minimum || null, notes: entry?.notes || null } : null;
}

// What to show now: null, or { latest, force, notes }.
export async function checkStoreUpdate(now = Date.now()) {
  const info = await latestStoreVersion();
  if (!info || !newer(info.latest, CURRENT)) return null;
  const force = !!info.minimum && newer(info.minimum, CURRENT);
  if (!force) {
    try {
      const saved = JSON.parse((await AsyncStorage.getItem(KEY)) || '{}');
      const later = saved.later?.[info.latest];
      if (later && now - later < ASK_AGAIN) return null;
    } catch (e) {}
  }
  return { latest: info.latest, force, notes: info.notes };
}

export async function remindLater(version, now = Date.now()) {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(KEY)) || '{}');
    await AsyncStorage.setItem(KEY, JSON.stringify({ later: { ...(saved.later || {}), [version]: now } }));
  } catch (e) {}
}

export async function openStore() {
  try {
    if (await Linking.canOpenURL(STORE_URL)) return await Linking.openURL(STORE_URL);
  } catch (e) {}
  Linking.openURL(STORE_WEB).catch(() => {});
}

// Over-the-air fixes: download a new JS bundle if there is one. Returns true when it is ready to apply.
let Updates = null;
try { Updates = require('expo-updates'); } catch (e) { Updates = null; }

export async function fetchOtaUpdate() {
  if (!Updates || __DEV__ || !Updates.isEnabled) return false;
  try {
    const res = await Updates.checkForUpdateAsync();
    if (!res.isAvailable) return false;
    const got = await Updates.fetchUpdateAsync();
    return !!got.isNew;
  } catch (e) {
    return false;
  }
}

export async function applyOtaUpdate() {
  try { await Updates?.reloadAsync(); } catch (e) {}
}

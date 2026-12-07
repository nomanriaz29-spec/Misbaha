import AsyncStorage from '@react-native-async-storage/async-storage';

// Ishraq and Duha ticks: nafl prayers, kept apart from the five fard prayers so they never count
// as missed or qada, and never change the prayer streak or the widgets' prayer ticks.
// Shape: { 'YYYY-MM-DD': { ishraq: 1, duha: 1 } }

export const NAFL = ['ishraq', 'duha'];
const KEY = 'ratb.nafl';
const MAX_DAYS = 730;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function cleanNafl(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [d, day] of Object.entries(raw)) {
    if (!DAY_RE.test(d) || !day || typeof day !== 'object') continue;
    const clean = {};
    for (const k of NAFL) if (day[k] === 1) clean[k] = 1;
    if (Object.keys(clean).length) out[d] = clean;
  }
  const keys = Object.keys(out).sort();
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_DAYS))) delete out[k];
  return out;
}

export async function loadNafl() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return cleanNafl(raw ? JSON.parse(raw) : {});
  } catch (e) {
    return {};
  }
}

export async function saveNafl(log) {
  try { await AsyncStorage.setItem(KEY, JSON.stringify(cleanNafl(log))); } catch (e) {}
}

export const isNaflDone = (log, day, k) => log?.[day]?.[k] === 1;

export function toggleNafl(log, day, k) {
  const cur = { ...(log?.[day] || {}) };
  if (cur[k] === 1) delete cur[k]; else cur[k] = 1;
  const next = { ...(log || {}) };
  if (Object.keys(cur).length) next[day] = cur; else delete next[day];
  return next;
}

// Days with each prayer in the month of `ref` (for History).
export function naflMonth(log, ref = new Date()) {
  const p = `${ref.getFullYear()}-${String(ref.getMonth() + 1).padStart(2, '0')}-`;
  const out = { ishraq: 0, duha: 0 };
  for (const [d, day] of Object.entries(log || {})) if (d.startsWith(p)) for (const k of NAFL) if (day[k] === 1) out[k]++;
  return out;
}

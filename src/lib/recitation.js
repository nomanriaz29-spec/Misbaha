import AsyncStorage from '@react-native-async-storage/async-storage';
import { meta, surahInfo } from './quran';

// Quran recitation, verse by verse: Mishary Rashid Alafasy from the Islamic Network CDN
// (alquran.cloud/cdn). The whole queue lives in a native expo-audio playlist, so it keeps
// playing with the screen off and shows controls on the Lock Screen.
// Verses saved for offline are played from the phone; everything else streams.

let audio = null;
try { audio = require('expo-audio'); } catch (e) { audio = null; }
let FS = null;
try { FS = require('expo-file-system'); } catch (e) { FS = null; }

export const RECITER = { id: 'ar.alafasy', name: 'Mishary Rashid Alafasy', bitrate: 128 };
export const REPEATS = [1, 3, 5, 10];
export const isAvailable = () => !!(audio && audio.createAudioPlaylist);
export const canSaveOffline = () => !!(FS && FS.File && FS.Directory && FS.Paths);

const KEY = 'ratb.recite';

// Global verse number, 1–6236, as the CDN counts them.
let OFFSETS = null;
export function globalAyah(s, a) {
  if (!OFFSETS) {
    OFFSETS = [0];
    meta().forEach((m, i) => OFFSETS.push(OFFSETS[i] + m[4]));
  }
  return OFFSETS[s - 1] + a;
}
export const remoteUrl = (s, a) => `https://cdn.islamic.network/quran/audio/${RECITER.bitrate}/${RECITER.id}/${globalAyah(s, a)}.mp3`;

// ---------- offline files ----------
function dir() {
  if (!canSaveOffline()) return null;
  const d = new FS.Directory(FS.Paths.document, 'recitation', RECITER.id);
  try { if (!d.exists) d.create({ intermediates: true, idempotent: true }); } catch (e) {}
  return d;
}
const name = (s, a) => `${String(s).padStart(3, '0')}${String(a).padStart(3, '0')}.mp3`;
function localFile(s, a) {
  const d = dir();
  return d ? new FS.File(d, name(s, a)) : null;
}
function hasLocal(s, a) {
  try { const f = localFile(s, a); return !!(f && f.exists && f.size > 0); } catch (e) { return false; }
}
const sourceFor = (s, a) => {
  const f = hasLocal(s, a) ? localFile(s, a) : null;
  return { uri: f ? f.uri : remoteUrl(s, a) };
};

export function isSurahSaved(s) {
  const n = surahInfo(s).verses;
  for (let a = 1; a <= n; a++) if (!hasLocal(s, a)) return false;
  return true;
}

let saving = null; // { s, done, total, cancel }
export async function saveSurah(s, onProgress) {
  if (!canSaveOffline()) throw new Error('offline saving unavailable');
  if (saving) saving.cancel = true;
  const job = { s, done: 0, total: surahInfo(s).verses, cancel: false };
  saving = job;
  const todo = [];
  for (let a = 1; a <= job.total; a++) { if (hasLocal(s, a)) job.done++; else todo.push(a); }
  onProgress && onProgress(job.done, job.total);
  let failed = 0;
  // Four at a time: quick, but gentle on the CDN.
  const worker = async () => {
    while (todo.length && !job.cancel) {
      const a = todo.shift();
      try {
        const f = localFile(s, a);
        if (f.exists) f.delete();
        await FS.File.downloadFileAsync(remoteUrl(s, a), f);
        job.done++;
      } catch (e) { failed++; }
      onProgress && onProgress(job.done, job.total);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  if (saving === job) saving = null;
  if (job.cancel) return false;
  if (failed) throw new Error(`${failed} verses failed`);
  return true;
}
export const cancelSave = () => { if (saving) saving.cancel = true; };

export function removeSurah(s) {
  const n = surahInfo(s).verses;
  for (let a = 1; a <= n; a++) {
    try { const f = localFile(s, a); if (f && f.exists) f.delete(); } catch (e) {}
  }
}

// ---------- player ----------
// Everyone (the reader, the mini player) listens to one shared state.
let state = { s: null, a: null, playing: false, buffering: false, repeat: 1, active: false, error: false };
const listeners = new Set();
const emit = (patch) => { state = { ...state, ...patch }; listeners.forEach((l) => l(state)); };
export const getState = () => state;
export function subscribe(fn) { listeners.add(fn); fn(state); return () => listeners.delete(fn); }

let playlist = null;
let subs = [];
let queue = []; // index -> verse number

AsyncStorage.getItem(KEY).then((raw) => {
  try { const v = JSON.parse(raw || '{}'); if (REPEATS.includes(v.repeat)) emit({ repeat: v.repeat }); } catch (e) {}
}).catch(() => {});

function teardown() {
  subs.forEach((x) => { try { x.remove(); } catch (e) {} });
  subs = [];
  if (playlist) {
    try { playlist.pause(); } catch (e) {}
    try { playlist.clearLockScreenControls(); } catch (e) {}
    try { playlist.destroy(); } catch (e) {}
  }
  playlist = null;
}

const lockMeta = (s, a) => ({
  title: `${surahInfo(s).name} · ${s}:${a}`,
  artist: RECITER.name,
  albumTitle: 'Ratb',
});

// Start reciting surah s from verse a. Each verse is queued `repeat` times.
export async function play(s, a = 1) {
  if (!isAvailable()) return false;
  teardown();
  const n = surahInfo(s).verses;
  const from = Math.min(Math.max(1, a), n);
  const rep = state.repeat;
  queue = [];
  const sources = [];
  for (let v = from; v <= n; v++) {
    const src = sourceFor(s, v);
    for (let r = 0; r < rep; r++) { queue.push(v); sources.push(src); }
  }
  try {
    await audio.setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' });
  } catch (e) {}
  try {
    playlist = audio.createAudioPlaylist({ sources, loop: 'none', updateInterval: 400 });
    subs.push(playlist.addListener('trackChanged', ({ currentIndex }) => {
      const v = queue[currentIndex];
      if (v) {
        emit({ a: v });
        try { playlist.updateLockScreenMetadata(lockMeta(s, v)); } catch (e) {}
      }
    }));
    subs.push(playlist.addListener('playlistStatusUpdate', (st) => {
      if (!st) return;
      const last = st.currentIndex >= queue.length - 1;
      if (st.didJustFinish && last) { stop(); return; }
      emit({ playing: !!st.playing, buffering: !!st.isBuffering });
    }));
    try { playlist.setActiveForLockScreen(true, lockMeta(s, from), { showNextTrack: true, showPreviousTrack: true }); } catch (e) {}
    playlist.play();
    emit({ s, a: from, playing: true, buffering: true, active: true, error: false });
    return true;
  } catch (e) {
    teardown();
    emit({ active: false, playing: false, error: true });
    return false;
  }
}

export function toggle() {
  if (!playlist) return state.s ? play(state.s, state.a || 1) : false;
  try { if (state.playing) playlist.pause(); else playlist.play(); } catch (e) {}
  emit({ playing: !state.playing });
  return true;
}

// Jump to the next or previous verse (skipping its repeats).
export function step(dir) {
  if (!state.s) return;
  const n = surahInfo(state.s).verses;
  const target = (state.a || 1) + dir;
  if (target < 1) return play(state.s, 1);
  if (target > n) return stop();
  if (!playlist) return play(state.s, target);
  const i = queue.indexOf(target);
  if (i >= 0) { try { playlist.skipTo(i); playlist.play(); } catch (e) {} emit({ a: target, playing: true }); }
  else play(state.s, target);
}

export function stop() {
  teardown();
  queue = [];
  emit({ playing: false, buffering: false, active: false });
}

// Changing the repeat count restarts the queue from the current verse.
export function setRepeat(r) {
  if (!REPEATS.includes(r)) return;
  emit({ repeat: r });
  AsyncStorage.setItem(KEY, JSON.stringify({ repeat: r })).catch(() => {});
  if (playlist && state.s) {
    const wasPlaying = state.playing;
    play(state.s, state.a || 1).then(() => { if (!wasPlaying) toggle(); });
  }
}
export const nextRepeat = () => setRepeat(REPEATS[(REPEATS.indexOf(state.repeat) + 1) % REPEATS.length]);

// Pause for the azan or any other sound the app plays.
export function pauseForOtherSound() {
  if (playlist && state.playing) { try { playlist.pause(); } catch (e) {} emit({ playing: false }); }
}

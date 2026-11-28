import { Platform } from 'react-native';
import { itemFor, isDone, isValidKey, dhikrName } from './recommend';
import { t } from '../i18n';

// iPhone counter widget (targets/prayer-widget/CounterWidget.swift).
// The app writes what the counter has open as "counter"; taps made on the widget are saved as
// "counterTaps" ({ key, day, base, n }) and added to the count here when the app opens.

const APP_GROUP = 'group.com.nomanriaz.misbaha';
const pad = (n) => String(n).padStart(2, '0');
export const widgetDay = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const blank = { step: 0, c: 0, extra: false };

let ExtensionStorage = null;
if (Platform.OS === 'ios') {
  try { ExtensionStorage = require('@bacons/apple-targets').ExtensionStorage; } catch (e) { ExtensionStorage = null; }
}

// Adds widget taps to the open counter the same way tapping in the app does, including moving on to
// a routine's next step. Returns the new progress, or the same object when nothing applies.
export function applyTaps(progress, taps, today = widgetDay()) {
  if (!progress || !taps || !(taps.n > 0) || taps.key !== progress.cur || taps.day !== today || !isValidKey(taps.key)) return progress;
  let p = { ...blank, ...(progress.prog[progress.cur] || {}) };
  let left = Math.floor(taps.n), added = 0;
  while (left > 0) {
    const k = itemFor(progress.cur, p.step);
    const last = k.type !== 'set' || k.step === k.set.steps.length - 1;
    if (k.target > 0 && !p.extra && p.c >= k.target) {
      if (last) break; // finished: the widget stops counting too
      p = { ...p, step: p.step + 1, c: 0 };
      continue;
    }
    p = { ...p, c: p.c + 1 };
    added += 1; left -= 1;
    if (k.target > 0 && !p.extra && p.c >= k.target && !last) p = { ...p, step: p.step + 1, c: 0 };
  }
  if (!added) return progress;
  return { ...progress, total: progress.total + added, prog: { ...progress.prog, [progress.cur]: p } };
}

const itemOut = (k) => ({ ar: k.item.ar || '', name: dhikrName(k.item) || '', target: k.target || 0 });

// What the widget shows for this progress.
export function counterPayload(progress, today = widgetDay()) {
  const key = progress.cur;
  const p = { ...blank, ...(progress.prog[key] || {}) };
  const k = itemFor(key, p.step);
  const isSet = k.type === 'set';
  const lastStep = !isSet || k.step === k.set.steps.length - 1;
  const item = itemOut(k);
  if (p.extra) item.target = 0; // "keep counting": no target
  return {
    key, day: today, c: p.c, item,
    first: isSet ? itemOut(itemFor(key, 0)) : null,
    lastStep,
    done: t('widget.counterDone'),
    tap: t('widget.counterTap'),
    of: t('widget.counterOf'),
    next: t('widget.counterNext'),
    finished: isDone(key, p),
  };
}

// Takes the taps made on the widget since the app last read them (null when there are none).
export function takeCounterTaps() {
  if (!ExtensionStorage) return null;
  try {
    const storage = new ExtensionStorage(APP_GROUP);
    const raw = storage.get('counterTaps');
    if (!raw) return null;
    storage.remove('counterTaps');
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

let lastWrite = '';
export function writeCounterWidget(progress) {
  if (!ExtensionStorage || !progress) return;
  try {
    const json = JSON.stringify(counterPayload(progress));
    if (json === lastWrite) return;
    new ExtensionStorage(APP_GROUP).set('counter', json);
    ExtensionStorage.reloadWidget();
    lastWrite = json;
  } catch (e) {}
}

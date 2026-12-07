// Ishraq and Duha, worked out from the day's sunrise and Dhuhr.
// - Ishraq starts once the sun has risen "a spear's length": most timetables put it 12-20 minutes after
//   sunrise, so the user picks the minutes (default 15) to match their masjid.
// - Praying is disliked while the sun is rising (sunrise until Ishraq) and at its zenith (zawal). Ratb
//   ends Duha 10 minutes before Dhuhr to stay clear of zawal.
// - The best time for Duha is when the day has warmed, about halfway between sunrise and zawal.

export const ISHRAQ_MIN = 10;
export const ISHRAQ_MAX = 25;
export const ISHRAQ_DEFAULT = 15;
const ZAWAL_MIN = 10; // minutes before Dhuhr
const NOW_WINDOW = 45 * 60000; // the "Ishraq time" card shows this long

export function ishraqMinutes(settings) {
  const m = settings?.ishraqMinutes;
  return Number.isInteger(m) ? Math.max(ISHRAQ_MIN, Math.min(ISHRAQ_MAX, m)) : ISHRAQ_DEFAULT;
}

// times: { fajr, sunrise, dhuhr, ... } from getTimes. Returns Dates, or null.
export function sunnahTimes(times, settings) {
  if (!times?.sunrise || !times?.dhuhr) return null;
  const ishraq = new Date(times.sunrise.getTime() + ishraqMinutes(settings) * 60000);
  // Zawal is astronomical: leave out the user's own Dhuhr fine-tuning.
  const dhuhr = times.dhuhr.getTime() - (settings?.adjust?.dhuhr || 0) * 60000;
  const duhaEnd = new Date(dhuhr - ZAWAL_MIN * 60000);
  const best = new Date(times.sunrise.getTime() + (duhaEnd.getTime() - times.sunrise.getTime()) / 2);
  return { ishraq, duhaEnd, best };
}

// What to show on the counter after Fajr:
//   'sit'    Fajr has come in; sit in dhikr until Ishraq
//   'rising' the sun is rising; wait (praying is disliked)
//   'now'    Ishraq has come in (shown for 45 minutes)
// null otherwise. `at` is the time to show (Ishraq, or the end of Duha for 'now').
export function ishraqPhase(times, settings, now = Date.now()) {
  const s = sunnahTimes(times, settings);
  if (!s || !times.fajr) return null;
  const n = +now;
  if (n >= times.fajr.getTime() && n < times.sunrise.getTime()) return { phase: 'sit', at: s.ishraq, end: s.duhaEnd };
  if (n >= times.sunrise.getTime() && n < s.ishraq.getTime()) return { phase: 'rising', at: s.ishraq, end: s.duhaEnd };
  if (n >= s.ishraq.getTime() && n < Math.min(s.ishraq.getTime() + NOW_WINDOW, s.duhaEnd.getTime())) return { phase: 'now', at: s.ishraq, end: s.duhaEnd };
  return null;
}

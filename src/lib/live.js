import { Platform } from 'react-native';
import { getTimes, PRAYER_KEYS, fmtTime } from './prayer';
import { t, isRTL } from '../i18n';
import { syncLive, scheduleLive, livePushSupported } from '../../modules/ratb-live';
import app from '../../app.json';

// iPhone Live Activity: a countdown on the Lock Screen and in the Dynamic Island that appears
// 20 minutes before each prayer and says "Time for salah" for a few minutes once it comes in.
// - When the app is open in that window, the app starts it itself (syncLive).
// - On iOS 17.2+ Ratb's push server starts it while the app is closed: we send it the coming
//   week's prayer times (no location, just times and names), see server/live-push.

export const LEAD = 20 * 60; // seconds before the prayer
export const AFTER = 5 * 60; // seconds it stays once the prayer has come in
const PUSH = app.expo.extra?.livePush || {};

// Prayers from AFTER seconds ago up to `hours` ahead, oldest first.
export function upcomingPrayers(settings, now = new Date(), hours = 24) {
  if (!settings?.location) return [];
  const out = [];
  const from = now.getTime() - AFTER * 1000, to = now.getTime() + hours * 3600 * 1000;
  for (let i = -1; i <= Math.ceil(hours / 24); i++) {
    const day = new Date(now);
    day.setHours(12, 0, 0, 0);
    day.setDate(day.getDate() + i);
    const tm = getTimes(settings.location, settings, day);
    if (!tm) continue;
    for (const k of PRAYER_KEYS) {
      const at = tm[k].getTime();
      if (at > from && at <= to) out.push({ at: Math.floor(at / 1000), key: k, name: t('prayer.' + k) });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

// What the push server needs: the next 7 days of prayers and the words to show.
export function pushSchedule(settings, now = new Date()) {
  const prayers = upcomingPrayers(settings, now, 24 * 7)
    .filter((p) => p.at * 1000 > now.getTime())
    .map((p) => ({ at: p.at, name: p.name, title: t('live.soon', { name: p.name, n: LEAD / 60 }), body: fmtTime(new Date(p.at * 1000)) }));
  return {
    env: typeof __DEV__ !== 'undefined' && __DEV__ ? 'sandbox' : 'production',
    lead: LEAD,
    after: AFTER,
    next: t('widget.next'),
    now: t('live.now'),
    rtl: isRTL(),
    prayers,
  };
}

// push=false: only start or end the countdown on this phone (used by the app's minute tick).
export function syncLiveActivity(settings, push = true) {
  if (Platform.OS !== 'ios' || !settings) return;
  const on = !!settings.liveCountdown && !!settings.location && !!settings.onboarded;
  const list = on ? upcomingPrayers(settings) : [];
  syncLive(on, list.map((p) => p.at), list.map((p) => p.name), t('widget.next'), t('live.now'), isRTL(), LEAD);
  if (push && PUSH.url && livePushSupported()) {
    scheduleLive(on, PUSH.url, PUSH.key || '', on ? pushSchedule(settings) : {});
  }
}

import { Platform } from 'react-native';
import { getTimes, PRAYER_KEYS } from './prayer';
import { sunnahTimes } from './ishraq';
import { t, isRTL } from '../i18n';
import { syncLive, handOverLive } from '../../modules/ratb-live';

// iPhone Live Activity: a countdown on the Lock Screen and in the Dynamic Island that appears
// 20 minutes before each prayer and says "Time for salah" for a few minutes once it comes in.
// iOS only lets an app start one while it is running, so the app checks when it opens, comes to the
// foreground and every 30 seconds while open (App.js). The prayer reminder brings people in on time.

export const LEAD = 20 * 60; // seconds before the prayer
export const AFTER = 5 * 60; // seconds it stays once the prayer has come in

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
    // Ishraq too, when the user shows it: the countdown then runs from just before sunrise.
    const sn = settings.ishraq !== false ? sunnahTimes(tm, settings) : null;
    if (sn && sn.ishraq.getTime() > from && sn.ishraq.getTime() <= to) out.push({ at: Math.floor(sn.ishraq.getTime() / 1000), key: 'ishraq', name: t('ishraq.name') });
  }
  return out.sort((a, b) => a.at - b.at);
}

export function syncLiveActivity(settings) {
  if (Platform.OS !== 'ios' || !settings) return;
  const on = !!settings.liveCountdown && !!settings.location && !!settings.onboarded;
  const list = on ? upcomingPrayers(settings) : [];
  syncLive(on, list.map((p) => p.at), list.map((p) => p.name), t('widget.next'), t('live.now'), isRTL(), LEAD);
}

// Leaving the app: iOS keeps the countdown on the Lock Screen and removes it 5 minutes after the prayer.
export function leaveLiveActivity() {
  if (Platform.OS === 'ios') handOverLive();
}

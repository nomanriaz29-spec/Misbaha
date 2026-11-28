import { Platform } from 'react-native';
import { getTimes, PRAYER_KEYS } from './prayer';
import { t, isRTL } from '../i18n';
import { syncLive } from '../../modules/ratb-live';

// iPhone Live Activity: a countdown to the next prayer on the Lock Screen and in the Dynamic Island.
// Called when the app opens, comes back to the foreground or the setting changes. The activity carries
// the next 24 hours of prayer times, so it moves on to the following prayer by itself.

export function upcomingPrayers(settings, now = new Date()) {
  if (!settings?.location) return { times: [], names: [] };
  const times = [], names = [];
  for (let i = 0; i < 2; i++) {
    const day = new Date(now);
    day.setHours(12, 0, 0, 0);
    day.setDate(day.getDate() + i);
    const tm = getTimes(settings.location, settings, day);
    if (!tm) continue;
    for (const k of PRAYER_KEYS) {
      const at = tm[k].getTime();
      if (at > now.getTime() && at - now.getTime() <= 24 * 3600 * 1000) { times.push(Math.floor(at / 1000)); names.push(t('prayer.' + k)); }
    }
  }
  return { times, names };
}

export function syncLiveActivity(settings) {
  if (Platform.OS !== 'ios' || !settings) return;
  const on = !!settings.liveCountdown && !!settings.location && !!settings.onboarded;
  const { times, names } = on ? upcomingPrayers(settings) : { times: [], names: [] };
  syncLive(on, settings.location?.name || '', times, names, t('widget.next'), isRTL());
}

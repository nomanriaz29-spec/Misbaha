import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, View, Text, Pressable, DevSettings, Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import { useFonts, Amiri_400Regular } from '@expo-google-fonts/amiri';
import { Fraunces_300Light, Fraunces_500Medium } from '@expo-google-fonts/fraunces';
import { Figtree_400Regular, Figtree_600SemiBold } from '@expo-google-fonts/figtree';

import { useTheme, FONTS } from './src/theme';
import { playSound, stopSound } from './src/lib/sounds';
import { loadSettings, saveSettings, loadProgress, saveProgress, todayKey } from './src/lib/storage';
import { loadNafl, saveNafl, toggleNafl } from './src/lib/nafl';
import { rescheduleAll, hasNotificationPermission, requestNotificationPermission, setupChannel } from './src/lib/notifications';
import { registerBackgroundRefresh } from './src/lib/background';
import { refreshLocationIfMoved } from './src/lib/location';
import { loadCustom, saveCustom, newCustomId, MAX_CUSTOM } from './src/lib/custom';
import { loadHistory, saveHistory, flushHistory, record, seedToday } from './src/lib/history';
import { loadSalah, saveSalah, togglePrayed } from './src/lib/salah';
import { prayedFromResponse } from './src/lib/salahActions';
import { syncSalahWidget } from './src/lib/widget';
import { takeCounterTaps, applyTaps, writeCounterWidget } from './src/lib/counterWidget';
import { syncLiveActivity, leaveLiveActivity } from './src/lib/live';
import { refreshAndroidWidgets } from './src/widgets/android';
import { isValidKey, isOpenableKey, isDone, setCustomRegistry } from './src/lib/recommend';
import { applyLang, needsDirectionChange, setDirection, t } from './src/i18n';
import Counter from './src/screens/Counter';
import Library from './src/screens/Library';
import CustomEditor from './src/screens/CustomEditor';
import Schedule, { buildPlan } from './src/screens/Schedule';
import Onboarding from './src/screens/Onboarding';
import Qibla from './src/screens/Qibla';
import Duas from './src/screens/Duas';
import History from './src/screens/History';
import Quran from './src/screens/Quran';
import Mosque from './src/screens/Mosque';
import Qada from './src/screens/Qada';
import { loadQada, saveQada } from './src/lib/qada';
import { markFirstUse } from './src/lib/review';
import { checkStoreUpdate, remindLater, openStore, fetchOtaUpdate, applyOtaUpdate } from './src/lib/appUpdate';
import { StoreUpdateCard, OtaReadyBar } from './src/components/UpdatePrompt';
import { findTimetable } from './src/lib/timetable';
import { jamaatTimes } from './src/lib/mosque';

const JAMAAT_WINDOW = 90 * 60000; // show the jamaat card from 90 minutes before

SplashScreen.preventAutoHideAsync().catch(() => {});

// Restart the JS app so a right-to-left / left-to-right switch takes effect.
async function restartApp() {
  try { await require('expo-updates').reloadAsync(); return true; } catch (e) {}
  try { DevSettings.reload(); return true; } catch (e) {}
  return false;
}

export default function App() {
  const theme = useTheme();
  const [fontsLoaded] = useFonts({ Amiri_400Regular, Fraunces_300Light, Fraunces_500Medium, Figtree_400Regular, Figtree_600SemiBold });
  const [settings, setSettings] = useState(null);
  const [progress, setProgressState] = useState(null);
  const [storeUpdate, setStoreUpdate] = useState(null); // { latest, force, notes } when a newer version is in the store
  const [otaReady, setOtaReady] = useState(false); // a downloaded fix is waiting for a restart
  const lastUpdateCheck = useRef(0);
  const checkUpdates = useCallback(async () => {
    if (Date.now() - lastUpdateCheck.current < 6 * 3600000) return; // at most every 6 hours
    lastUpdateCheck.current = Date.now();
    if (await fetchOtaUpdate()) setOtaReady(true);
    const info = await checkStoreUpdate();
    if (info) setStoreUpdate(info);
  }, []);
  const [history, setHistory] = useState(null);
  const [salah, setSalah] = useState(null); // prayer tracker
  const [nafl, setNafl] = useState({}); // Ishraq and Duha ticks
  const [custom, setCustom] = useState(null);
  const [qada, setQadaState] = useState(null); // make-up prayers
  const [mosqueFrom, setMosqueFrom] = useState(null); // sheet to return to when My mosque closes
  const [incoming, setIncoming] = useState(null); // a shared mosque timetable waiting to be confirmed
  const [notifOn, setNotifOn] = useState(false);
  const [sheet, setSheet] = useState(null); // 'lib' | 'sched' | 'settings' | 'duas' | 'qibla' | 'history' | 'quran' | 'edit'
  const [tour, setTour] = useState(false); // interactive tour of the main screen
  const [editing, setEditing] = useState(null); // custom dhikr being edited, or 'new'
  const [quranSurah, setQuranSurah] = useState(null);
  const [restartNote, setRestartNote] = useState(false);
  const [, setTick] = useState(0);
  const [azanPlaying, setAzanPlaying] = useState(false);
  const settingsRef = useRef(null);
  settingsRef.current = settings;

  // The language must be set before anything renders text.
  if (settings) applyLang(settings.lang);

  // Load saved state.
  useEffect(() => {
    (async () => {
      markFirstUse();
      const [s, cu, p, h, sl, qd] = await Promise.all([loadSettings(), loadCustom(), loadProgress(), loadHistory(), loadSalah(), loadQada()]);
      setQadaState(qd);
      setCustomRegistry(cu);
      const lang = applyLang(s.lang);
      if (needsDirectionChange(lang)) setDirection(lang); // applies from the next launch
      if (!isOpenableKey(p.cur)) p.cur = 'set:salah';
      const seeded = seedToday(h, p);
      if (seeded !== h) saveHistory(seeded);
      setCustom(cu); setSettings(s); setProgressState(p); setHistory(seeded);
      setSalah(syncSalahWidget(sl).log); // picks up prayers ticked on the iPhone widget
      loadNafl().then(setNafl);
      await setupChannel();
      setNotifOn(await hasNotificationPermission());
      if (s.onboarded) { rescheduleAll(s).catch(() => {}); registerBackgroundRefresh(); checkTravel(s); }
      // counts made on the iPhone counter widget (after the first render, so they go into history)
      const taps = takeCounterTaps();
      if (taps) setTimeout(() => setProgress((cur) => applyTaps(cur, taps)), 0);
      syncLiveActivity(s);
      if (s.onboarded) setTimeout(checkUpdates, 4000); // after the app has settled
    })();
  }, []);

  const ready = fontsLoaded && settings && progress && history && custom && salah && qada;
  const isReady = !!ready;
  useEffect(() => { if (ready) SplashScreen.hideAsync().catch(() => {}); }, [ready]);

  const setProgress = useCallback((updater) => {
    setProgressState((cur) => {
      const next = typeof updater === 'function' ? updater(cur) : updater;
      saveProgress(next);
      return next;
    });
  }, []);

  // Record every count and completion into today's history.
  const prevProg = useRef(null);
  useEffect(() => {
    const prev = prevProg.current;
    prevProg.current = progress;
    if (!prev || !progress || prev.day !== progress.day || prev.cur !== progress.cur) return;
    const key = progress.cur;
    const delta = progress.total - prev.total;
    const was = isDone(key, prev.prog[key]), now = isDone(key, progress.prog[key]);
    const doneDelta = now && !was ? 1 : was && !now && delta < 0 ? -1 : 0;
    if (!delta && !doneDelta) return;
    setHistory((h) => { const n = record(h, key, delta, doneDelta); saveHistory(n); return n; });
  }, [progress]);

  // Keep the iPhone counter widget showing what the counter has open (written at most every half second).
  useEffect(() => {
    if (!progress) return;
    const id = setTimeout(() => writeCounterWidget(progress), 500);
    return () => clearTimeout(id);
  }, [progress]);

  const update = useCallback((patch) => {
    setSettings((cur) => {
      const next = { ...cur, ...patch };
      applyLang(next.lang); // notifications and the widget use the new language
      saveSettings(next);
      rescheduleAll(next).catch(() => {});
      syncLiveActivity(next);
      return next;
    });
  }, []);

  // First time after onboarding: start the interactive tour once (when nothing else is open).
  const guideShown = useRef(false);
  useEffect(() => {
    if (!settings?.onboarded || settings.guideSeen || sheet || guideShown.current) return undefined;
    const id = setTimeout(() => { guideShown.current = true; setTour(true); }, 1200);
    return () => clearTimeout(id);
  }, [settings?.onboarded, settings?.guideSeen, sheet]);

  // Travelled more than 15 km since the last check? Move prayer times to the new place.
  const checkTravel = useCallback(async (s) => {
    const patch = await refreshLocationIfMoved(s);
    if (!patch) return;
    const { moved, ...rest } = patch;
    update(rest);
  }, [update]);

  // While the app is open, start the prayer countdown when the 20 minutes begin (iPhone).
  useEffect(() => {
    const id = setInterval(() => {
      if (AppState.currentState === 'active') syncLiveActivity(settingsRef.current);
    }, 30000);
    return () => clearInterval(id);
  }, []);
  // When the app comes back to the foreground: new day? refresh reminders and the "next" chip.
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (st) => {
      if (st === 'background') leaveLiveActivity();
      if (st !== 'active') { flushHistory(); return; }
      setProgressState((cur) => (cur && cur.day !== todayKey() ? { day: todayKey(), total: 0, cur: cur.cur, prog: {} } : cur));
      setNotifOn(await hasNotificationPermission());
      const taps = takeCounterTaps(); // counted on the widget while the app was closed
      if (taps) setProgress((cur) => applyTaps(cur, taps));
      syncLiveActivity(settingsRef.current);
      if (settingsRef.current?.onboarded) checkUpdates();
      // prayers ticked on a widget or from a notification while the app was closed
      const fresh = await loadSalah();
      const synced = syncSalahWidget(fresh);
      setSalah(synced.log);
      if (settingsRef.current?.onboarded) { rescheduleAll(settingsRef.current).catch(() => {}); checkTravel(settingsRef.current); }
      setTick((x) => x + 1);
    });
    const timer = setInterval(() => setTick((x) => x + 1), 60000);
    return () => { sub.remove(); clearInterval(timer); };
  }, []);

  // Prayer tracker: tick or untick one prayer, then update the widgets.
  const toggleSalah = useCallback((day, key) => {
    setSalah((cur) => {
      const next = togglePrayed(cur || {}, day, key);
      saveSalah(next);
      syncSalahWidget(next);
      refreshAndroidWidgets(settingsRef.current);
      return next;
    });
  }, []);

  // Ishraq / Duha tick (nafl: never counted as missed).
  const onToggleNafl = useCallback((day, key) => {
    setNafl((cur) => { const next = toggleNafl(cur, day, key); saveNafl(next); return next; });
  }, []);

  const openQuran = (surah) => { setQuranSurah(surah || null); setSheet('quran'); };
  const openMosque = (from = null) => { setMosqueFrom(from); setSheet('mosque'); };
  const setQada = useCallback((q) => { setQadaState(q); saveQada(q); }, []);

  // Tapping a notification opens the matching routine, dua or surah.
  const response = Notifications.useLastNotificationResponse();
  const handled = useRef(null);
  useEffect(() => {
    if (!response || !progress) return;
    const id = response.notification.request.identifier + ':' + response.notification.date;
    if (handled.current === id) return;
    handled.current = id;
    const data = response.notification.request.content.data || {};
    // "Prayed ✓" button: tick the prayer (salahActions saves it too); nothing to open.
    const prayed = prayedFromResponse(response);
    if (prayed) { setSalah((cur) => { const n = { ...cur, [prayed.day]: { ...(cur?.[prayed.day] || {}), [prayed.prayer]: { v: 1, at: Date.now() } } }; saveSalah(n); return n; }); return; }
    const q = typeof data.open === 'string' && /^quran:(\d{1,3})$/.exec(data.open);
    if (q && +q[1] >= 1 && +q[1] <= 114) openQuran(+q[1]);
    else if (isOpenableKey(data.open)) { setProgress((cur) => ({ ...cur, cur: data.open })); setSheet(null); }
    // Tapped a prayer-time alert: play the complete azan (the notification only carries its opening).
    if (data.azan === true && settingsRef.current?.alert?.sound === 'azan') {
      playSound('full', () => setAzanPlaying(false)).then((ok) => setAzanPlaying(ok));
    }
  }, [response, progress, setProgress]);

  // Links from the widgets: misbaha://quran/<surah>/<verse> and misbaha://prayers
  const handleUrl = useCallback((url) => {
    // A shared mosque timetable: misbaha://mosque/RATB1.<code>
    if (typeof url === 'string' && /^misbaha:\/\/mosque\//.test(url)) {
      const m = findTimetable(url);
      if (m) { setIncoming(m); setMosqueFrom(null); setSheet('mosque'); }
      return;
    }
    if (typeof url === 'string' && /^misbaha:\/\/prayers\b/.test(url)) { setSheet('sched'); return; }
    if (typeof url === 'string' && /^misbaha:\/\/salah\b/.test(url)) { setSheet('history'); return; }
    const m = typeof url === 'string' && /^misbaha:\/\/quran\/(\d{1,3})(?:\/(\d{1,3}))?/.exec(url);
    if (!m) return;
    const s = +m[1], a = +(m[2] || 1);
    if (s >= 1 && s <= 114 && a >= 1 && a <= 286) { setQuranSurah({ s, a }); setSheet('quran'); }
  }, []);
  useEffect(() => {
    if (!isReady) return;
    Linking.getInitialURL().then(handleUrl).catch(() => {});
    const sub = Linking.addEventListener('url', (e) => handleUrl(e.url));
    return () => sub.remove();
  }, [isReady, handleUrl]);

  // Switching between a left-to-right and a right-to-left language needs a restart.
  const changeLanguage = async (lang) => {
    update({ lang });
    const applied = applyLang(lang);
    if (needsDirectionChange(applied)) {
      setDirection(applied);
      setTimeout(async () => { if (!(await restartApp())) setRestartNote(true); }, 300);
    }
  };

  // Custom dhikr
  const saveCustomItem = (fields) => {
    const list = editing && editing !== 'new'
      ? custom.map((d) => (d.id === editing.id ? { ...d, ...fields } : d))
      : [...custom, { id: newCustomId(), ...fields }].slice(0, MAX_CUSTOM);
    setCustom(list); setCustomRegistry(list); saveCustom(list);
    const key = editing && editing !== 'new' ? 'my:' + editing.id : 'my:' + list[list.length - 1].id;
    setEditing(null);
    setProgress((cur) => ({ ...cur, cur: key }));
    setSheet(null);
  };
  const deleteCustomItem = () => {
    const list = custom.filter((d) => d.id !== editing.id);
    setCustom(list); setCustomRegistry(list); saveCustom(list);
    setProgress((cur) => (cur.cur === 'my:' + editing.id ? { ...cur, cur: 'set:salah' } : cur));
    setEditing(null);
    setSheet('lib');
  };

  if (!ready) return <View style={{ flex: 1, backgroundColor: theme.bg }} />;

  if (!settings.onboarded || !settings.location) {
    return (
      <SafeAreaProvider>
        <StatusBar style={theme.dark ? 'light' : 'dark'} />
        <Onboarding theme={theme} onDone={(patch, granted, wantsMosque) => { setNotifOn(granted); update(patch); registerBackgroundRefresh(); if (wantsMosque) openMosque(null); }} />
      </SafeAreaProvider>
    );
  }

  const plan = buildPlan(settings);
  const now = Date.now();
  const next = plan.find((x) => x.at.getTime() > now) || null;
  // Next jamaat at the user's mosque (today, or tomorrow's Fajr after Isha).
  let jamaat = null;
  if (settings.mosque) {
    const d = new Date();
    const jt = jamaatTimes(settings, d);
    let k = jt && ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].find((p) => jt[p].getTime() > now - 60000);
    let at = k ? jt[k] : null, friday = jt?.isJumuah;
    if (jt && !k) {
      const tm = new Date(d); tm.setDate(tm.getDate() + 1);
      const jn = jamaatTimes(settings, tm);
      k = 'fajr'; at = jn.fajr; friday = jn.isJumuah;
    }
    if (at) jamaat = { prayer: t(k === 'dhuhr' && friday ? 'jamaat.jumuah' : 'prayer.' + k), at, mosque: settings.mosque.name };
  }
  // The card shows only in the 90 minutes before a jamaat (and a minute after), and can be swiped away until the next one.
  if (jamaat && (jamaat.at.getTime() - now > JAMAAT_WINDOW || settings.jamaatHidden === jamaat.at.getTime())) jamaat = null;
  const hideJamaat = () => { if (jamaat) update({ jamaatHidden: jamaat.at.getTime() }); };
  const choose = (key) => { if (!isOpenableKey(key)) return; setProgress((cur) => ({ ...cur, cur: key })); setSheet(null); };

  return (
    <SafeAreaProvider>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <Counter
        theme={theme}
        progress={progress}
        setProgress={setProgress}
        settings={settings}
        next={next}
        jamaat={jamaat}
        onOpenMosque={() => openMosque(null)}
        onHideJamaat={hideJamaat}
        onHideIshraq={() => update({ ishraqHidden: todayKey() })}
        onOpenLibrary={() => setSheet('lib')}
        onChoose={choose}
        onOpenDuas={() => setSheet('duas')}
        onOpenSchedule={() => setSheet('sched')}
        onOpenQibla={() => setSheet('qibla')}
        onOpenHistory={() => setSheet('history')}
        onOpenSettings={() => setSheet('settings')}
        tour={tour && !sheet && !storeUpdate}
        onTourEnd={() => { setTour(false); if (!settings.guideSeen) update({ guideSeen: true }); }}
        onOpenQuran={() => openQuran(null)}
      />
      {(azanPlaying || restartNote) && (
        <Pressable
          onPress={() => { if (azanPlaying) { stopSound(); setAzanPlaying(false); } else setRestartNote(false); }}
          accessibilityRole="button"
          style={{ position: 'absolute', left: 16, right: 16, bottom: 110, paddingVertical: 14, paddingHorizontal: 18, borderRadius: 18,
            backgroundColor: theme.brass, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <Text style={{ color: theme.bg, fontFamily: FONTS.uiBold, fontSize: 16, flexShrink: 1 }}>{azanPlaying ? t('azan.playing') : t('lang.restart')}</Text>
          <Text style={{ color: theme.bg, fontFamily: FONTS.ui, fontSize: 15 }}>{azanPlaying ? t('azan.stop') : '✕'}</Text>
        </Pressable>
      )}
      <History visible={sheet === 'history'} onClose={() => setSheet(null)} history={history} salah={salah} onToggleSalah={toggleSalah} nafl={nafl} onToggleNafl={onToggleNafl} settings={settings} qada={qada} onOpenQada={() => setSheet('qada')} theme={theme} />
      <Qada visible={sheet === 'qada'} onClose={() => setSheet('history')} qada={qada} setQada={setQada} settings={settings} theme={theme} />
      <Duas visible={sheet === 'duas'} onClose={() => setSheet(null)} onChoose={choose} theme={theme} />
      <Qibla visible={sheet === 'qibla'} onClose={() => setSheet(null)} settings={settings} theme={theme} />
      <Mosque visible={sheet === 'mosque'} onClose={() => { setIncoming(null); setSheet(mosqueFrom); }} settings={settings} update={update} incoming={incoming} onIncomingDone={() => setIncoming(null)} theme={theme} />
      <Quran visible={sheet === 'quran'} onClose={() => setSheet(null)} openSurah={quranSurah} theme={theme} />
      <Library
        visible={sheet === 'lib'}
        onClose={() => setSheet(null)}
        onChoose={choose}
        progress={progress}
        custom={custom}
        onAddCustom={() => { setEditing('new'); setSheet('edit'); }}
        onEditCustom={(d) => { setEditing(d); setSheet('edit'); }}
        theme={theme}
      />
      <CustomEditor
        visible={sheet === 'edit'}
        initial={editing && editing !== 'new' ? editing : null}
        onSave={saveCustomItem}
        onDelete={deleteCustomItem}
        onClose={() => { setEditing(null); setSheet('lib'); }}
        theme={theme}
      />
      {['sched', 'settings'].map((m) => (
        <Schedule
          key={m}
          mode={m === 'settings' ? 'settings' : 'prayers'}
          visible={sheet === m}
          onClose={() => setSheet(null)}
          onStart={choose}
          settings={settings}
          update={update}
          notifOn={notifOn}
          onEnableNotifs={async () => { const g = await requestNotificationPermission(); setNotifOn(g); if (g) rescheduleAll(settings); }}
          onLanguage={changeLanguage}
          onOpenMosque={() => openMosque(m)}
          onOpenSettings={() => setSheet('settings')}
          onOpenGuide={() => { setSheet(null); setTimeout(() => setTour(true), 400); }}
          onOpenHistory={() => setSheet('history')}
          salah={salah}
          onToggleSalah={toggleSalah}
          nafl={nafl}
          onToggleNafl={onToggleNafl}
          theme={theme}
        />
      ))}
      <OtaReadyBar visible={otaReady && !storeUpdate && !sheet && !tour} onRestart={applyOtaUpdate} theme={theme} />
      <StoreUpdateCard info={storeUpdate} theme={theme}
        onUpdate={() => { openStore(); if (!storeUpdate.force) setStoreUpdate(null); }}
        onLater={() => { remindLater(storeUpdate.latest); setStoreUpdate(null); }} />
    </SafeAreaProvider>
  );
}

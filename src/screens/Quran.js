import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, View, Text, Pressable, TextInput, FlatList, StyleSheet, useWindowDimensions, I18nManager } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { surahInfo, arabic, translation, arabicNumber, BISMILLAH, hasBismillahHeader, loadQuranState, saveQuranState, TR_OPTIONS } from '../lib/quran';
import { t, getLang } from '../i18n';
import VerseCard from '../components/VerseCard';
import { FONTS } from '../theme';
import { ORIENTATIONS, useLayout } from '../lib/layout';
import RecitePlayer, { useRecitation } from '../components/RecitePlayer';
import { play as recite, toggle as toggleRecite, isAvailable as canRecite, canSaveOffline, RECITER, isSurahSaved, saveSurah, removeSurah } from '../lib/recitation';

const SIZES = [0.85, 1, 1.2, 1.4];
// Translations named in their own language in the menu, whatever the app language.
const NATIVE = { id: 'Bahasa Indonesia', tr: 'Türkçe', bn: 'বাংলা', fr: 'Français' };
const ALL = Array.from({ length: 114 }, (_, i) => i + 1);

// Quran reader: surah list with search, continue reading, bookmarks and a Friday shortcut to al-Kahf.
export default function Quran({ visible, onClose, openSurah, theme }) {
  const { side } = useLayout(0, 760); // a readable column in the middle on tablets
  const lang = getLang();
  const [state, setState] = useState(null);
  const [surah, setSurah] = useState(null);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const listRef = useRef(null);
  const startAyah = useRef(1);

  useEffect(() => { if (visible && !state) loadQuranState(lang).then(setState); }, [visible]);
  // openSurah: a surah number, or { s, a } to open at a verse (from the verse-of-the-day widget).
  useEffect(() => {
    if (!visible || !openSurah) return;
    const s = typeof openSurah === 'number' ? openSurah : openSurah.s;
    startAyah.current = typeof openSurah === 'number' ? 1 : openSurah.a || 1;
    setSelected(null);
    setSurah(null); // remount the reader so it scrolls even when the same surah is already open
    setTimeout(() => setSurah(s), 0);
  }, [visible, openSurah]);
  useEffect(() => { if (!visible) { setSelected(null); setQuery(''); } }, [visible]);

  const update = useCallback((patch) => {
    setState((cur) => { const next = { ...cur, ...patch }; saveQuranState(next); return next; });
  }, []);

  const open = (s, a = 1) => { startAyah.current = a; setSelected(null); setSurah(s); };
  const isMarked = (s, a) => !!state?.marks.find((m) => m.s === s && m.a === a);
  const toggleMark = (s, a) => update({ marks: isMarked(s, a) ? state.marks.filter((m) => !(m.s === s && m.a === a)) : [{ s, a }, ...state.marks] });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ALL;
    return ALL.filter((n) => {
      const i = surahInfo(n);
      return String(n) === q || i.name.toLowerCase().includes(q) || i.meaning.toLowerCase().includes(q) || i.ar.includes(query.trim());
    });
  }, [query]);

  const isFriday = new Date().getDay() === 5;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={() => (surah ? setSurah(null) : onClose())} presentationStyle="fullScreen" supportedOrientations={ORIENTATIONS}>
      <SafeAreaView style={[styles.wrap, { backgroundColor: theme.bg, paddingHorizontal: side }]}>
        {!surah || !state ? (
          <>
            <View style={styles.head}>
              <Text style={[styles.title, { color: theme.fg }]}>{t('quran.title')}</Text>
              <Pressable onPress={onClose} style={[styles.pill, { backgroundColor: theme.surface, borderColor: theme.line }]}>
                <Text style={{ color: theme.fg, fontFamily: FONTS.ui, fontSize: 15 }}>{t('common.done')}</Text>
              </Pressable>
            </View>
            <FlatList
              data={filtered}
              keyExtractor={(n) => String(n)}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 110, gap: 0 }}
              ListHeaderComponent={
                <View style={{ gap: 10, marginBottom: 12 }}>
                  {state?.last && (
                    <Card theme={theme} accent onPress={() => open(state.last.s, state.last.a)}
                      title={t('quran.continue')} sub={`${surahInfo(state.last.s).name} · ${t('quran.verse', { n: state.last.a })}`} />
                  )}
                  {isFriday && <Card theme={theme} onPress={() => open(18)} title={t('quran.kahf')} sub={t('quran.kahfSub')} />}
                  {state?.marks.length ? (
                    <View style={[styles.box, { backgroundColor: theme.surface, borderColor: theme.line }]}>
                      <Text style={[styles.lbl, { color: theme.muted }]}>{t('quran.bookmarks')}</Text>
                      {state.marks.slice(0, 5).map((m) => (
                        <Pressable key={m.s + ':' + m.a} onPress={() => open(m.s, m.a)} style={styles.markRow}>
                          <Text style={{ color: theme.fg, fontFamily: FONTS.ui, fontSize: 16 }}>★  {surahInfo(m.s).name} {m.s}:{m.a}</Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                  <TextInput value={query} onChangeText={setQuery} placeholder={t('quran.search')} placeholderTextColor={theme.muted}
                    style={[styles.search, { color: theme.fg, borderColor: theme.line, backgroundColor: theme.surface }]} />
                </View>
              }
              renderItem={({ item: n }) => {
                const i = surahInfo(n);
                return (
                  <Pressable onPress={() => open(n)} style={[styles.surahRow, { borderBottomColor: theme.line }]}>
                    <View style={[styles.num, { borderColor: theme.brass }]}><Text style={{ color: theme.brass, fontFamily: FONTS.numMed, fontSize: 14 }}>{n}</Text></View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ color: theme.fg, fontFamily: FONTS.uiBold, fontSize: 17 }}>{i.name}</Text>
                      <Text style={{ color: theme.muted, fontFamily: FONTS.ui, fontSize: 13.5 }} numberOfLines={1}>
                        {lang === 'en' ? i.meaning + ' · ' : ''}{t(i.place === 'M' ? 'quran.makki' : 'quran.madani')} · {t('quran.verses', { n: i.verses })}
                      </Text>
                    </View>
                    <Text style={[styles.surahAr, { color: theme.fg }]}>{i.ar.replace('سُوْرَةُ ', '')}</Text>
                  </Pressable>
                );
              }}
            />
          </>
        ) : (
          <Reader
            key={surah}
            surah={surah}
            startAyah={startAyah.current}
            state={state}
            update={update}
            lang={lang}
            theme={theme}
            listRef={listRef}
            selected={selected}
            setSelected={setSelected}
            isMarked={isMarked}
            toggleMark={toggleMark}
            onBack={() => setSurah(null)}
            onNext={surah < 114 ? () => open(surah + 1) : null}
          />
        )}
        <RecitePlayer theme={theme} onOpen={(s, a) => { if (s !== surah) open(s, a); }} />
      </SafeAreaView>
    </Modal>
  );
}

function Reader({ surah, startAyah, state, update, lang, theme, listRef, selected, setSelected, isMarked, toggleMark, onBack, onNext }) {
  const { width: winW } = useWindowDimensions();
  const info = surahInfo(surah);
  const ar = useMemo(() => arabic(surah), [surah]);
  const mode = state.tr || 'off';
  // One or two translations under each verse ('both' = English + Urdu).
  const trs = useMemo(() => (mode === 'off' ? [] : (mode === 'both' ? ['en', 'ur'] : [mode]).map((l) => ({ l, text: translation(surah, l) })).filter((x) => x.text)), [surah, mode]);
  const [shareAyah, setShareAyah] = useState(null); // verse number whose picture card is open
  const [menu, setMenu] = useState(null); // { y, right } of the open dropdown, placed under its button ('right' is mirrored in RTL layouts)
  const trBtn = useRef(null);
  const openMenu = () => trBtn.current?.measureInWindow((x, y, w, h) => setMenu({ y: y + h + 6, right: Math.max(8, I18nManager.isRTL ? x : winW - x - w) }));
  const trText = (o) => NATIVE[o] || t({ off: 'quran.trOff', en: 'quran.trEn', ur: 'quran.trUr', both: 'quran.trBoth' }[o]);
  const scale = state.size || 1;
  const data = useMemo(() => ar.map((text, i) => ({ a: i + 1, text })), [ar]);
  const lastSaved = useRef(0);
  const rs = useRecitation();
  const nowA = rs && rs.active && rs.s === surah ? rs.a : null;
  const dragAt = useRef(0);
  const [offline, setOffline] = useState(() => (canSaveOffline() ? (isSurahSaved(surah) ? 'saved' : 'none') : 'off'));
  const [pct, setPct] = useState(0);
  const [msg, setMsg] = useState(null);

  // Follow along: keep the verse being recited in view, unless the reader scrolled in the last few seconds.
  useEffect(() => {
    if (!nowA || Date.now() - dragAt.current < 4000) return;
    listRef.current?.scrollToIndex({ index: Math.min(nowA - 1, data.length - 1), animated: true, viewPosition: 0.2 });
  }, [nowA]);
  useEffect(() => { if (rs?.error) setMsg(t('audio.error')); }, [rs?.error]);

  const listen = () => {
    if (rs && rs.active && rs.s === surah) return toggleRecite();
    const from = selected || (state.last && state.last.s === surah ? state.last.a : 1);
    setMsg(null);
    recite(surah, from);
  };
  const save = async () => {
    if (offline === 'saving') return;
    setMsg(null); setOffline('saving'); setPct(0);
    try {
      const ok = await saveSurah(surah, (d, n) => setPct(Math.round((d / n) * 100)));
      setOffline(ok ? 'saved' : 'none');
    } catch (e) {
      setOffline('none'); setMsg(t('audio.saveFail'));
    }
  };
  const unsave = () => { removeSurah(surah); setOffline('none'); };

  useEffect(() => {
    if (startAyah > 1) setTimeout(() => listRef.current?.scrollToIndex({ index: Math.min(startAyah - 1, data.length - 1), animated: false, viewPosition: 0 }), 50);
    update({ last: { s: surah, a: startAyah } });
  }, [surah]);

  // Remember the first fully visible verse as the reading position.
  const onViewable = useRef(({ viewableItems }) => {
    const first = viewableItems.find((v) => v.isViewable);
    if (first && Date.now() - lastSaved.current > 1500) {
      lastSaved.current = Date.now();
      update({ last: { s: surah, a: first.item.a } });
    }
  }).current;

  const cycleSize = () => update({ size: SIZES[(SIZES.indexOf(scale) + 1) % SIZES.length] });

  return (
    <>
      <View style={styles.head}>
        <Pressable onPress={onBack} hitSlop={8} style={[styles.pill, { backgroundColor: theme.surface, borderColor: theme.line }]}>
          <Text style={{ color: theme.fg, fontFamily: FONTS.ui, fontSize: 15 }}>‹ {t('quran.surahs')}</Text>
        </Pressable>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable ref={trBtn} onPress={openMenu} accessibilityRole="button" accessibilityLabel={t('quran.trPick')}
            style={[styles.pill, { borderColor: mode !== 'off' ? theme.brass : theme.line }, mode !== 'off' && { backgroundColor: theme.brassSoft }]}>
            <Text style={{ color: theme.fg, fontFamily: FONTS.ui, fontSize: 15 }}>{trText(mode)} ▾</Text>
          </Pressable>
          <Pressable onPress={cycleSize} accessibilityLabel={t('quran.textSize')} style={[styles.pill, { borderColor: theme.line }]}>
            <Text style={{ color: theme.fg, fontFamily: FONTS.ui, fontSize: 15 }}>A{scale > 1 ? '+' : scale < 1 ? '−' : ''}</Text>
          </Pressable>
        </View>
      </View>
      <Modal visible={!!menu} transparent animationType="fade" onRequestClose={() => setMenu(null)} supportedOrientations={ORIENTATIONS}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setMenu(null)} accessibilityLabel={t('quran.trPick')} />
        {menu && (
          <View style={[styles.menu, { top: menu.y, right: menu.right, backgroundColor: theme.surface, borderColor: theme.line }]}>
            {TR_OPTIONS.map((o) => (
              <Pressable key={o} onPress={() => { update({ tr: o }); setMenu(null); }} accessibilityRole="menuitem" accessibilityState={{ selected: mode === o }}
                style={({ pressed }) => [styles.menuRow, pressed && { opacity: 0.6 }]}>
                <Text style={{ color: theme.fg, fontFamily: mode === o ? FONTS.uiBold : FONTS.ui, fontSize: 16 }}>{trText(o)}</Text>
                {mode === o && <Text style={{ color: theme.brass, fontSize: 16 }}>✓</Text>}
              </Pressable>
            ))}
          </View>
        )}
      </Modal>
      {shareAyah ? <VerseCard verse={{ s: surah, a: shareAyah }} trLang={mode} theme={theme} onClose={() => setShareAyah(null)} /> : null}
      <FlatList
        ref={listRef}
        data={data}
        keyExtractor={(v) => String(v.a)}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        onScrollBeginDrag={() => { dragAt.current = Date.now(); }}
        onScrollToIndexFailed={(e) => setTimeout(() => listRef.current?.scrollToIndex({ index: e.index, animated: false }), 200)}
        initialNumToRender={Math.min(data.length, Math.max(12, startAyah + 4))}
        contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 120 }}
        ListHeaderComponent={
          <View style={styles.surahHead}>
            <Text style={[styles.surahTitleAr, { color: theme.fg }]}>{info.ar}</Text>
            <Text style={{ color: theme.fg, fontFamily: FONTS.uiBold, fontSize: 18 }}>{info.name}{lang === 'en' ? ' · ' + info.meaning : ''}</Text>
            <Text style={{ color: theme.muted, fontFamily: FONTS.ui, fontSize: 14 }}>
              {t(info.place === 'M' ? 'quran.makki' : 'quran.madani')} · {t('quran.verses', { n: info.verses })} · {t('quran.juz', { n: info.juz })}
            </Text>
            <Text style={{ color: theme.muted, fontFamily: FONTS.ui, fontSize: 12.5, opacity: 0.8 }}>{t('quran.shareHint')}</Text>
            {canRecite() && (
              <View style={styles.audioBox}>
                <Pressable onPress={listen} accessibilityRole="button" accessibilityLabel={nowA && rs.playing ? t('audio.pause') : t('audio.listen')}
                  style={({ pressed }) => [styles.listenBtn, { backgroundColor: theme.brass }, pressed && { opacity: 0.75 }]}>
                  <Text style={{ color: theme.bg, fontFamily: FONTS.uiBold, fontSize: 22 }}>{nowA && rs.playing ? '❚❚' : '▶\uFE0E'}</Text>
                  <View>
                    <Text style={{ color: theme.bg, fontFamily: FONTS.uiBold, fontSize: 19 }}>{nowA && rs.playing ? t('audio.pause') : t('audio.listen')}</Text>
                    <Text style={{ color: theme.bg, fontFamily: FONTS.ui, fontSize: 13.5, opacity: 0.85 }}>{RECITER.name}</Text>
                  </View>
                </Pressable>
                {offline !== 'off' && (offline === 'saved' ? (
                  <View style={[styles.offBtn, { borderColor: theme.line }]}>
                    <Text style={{ color: theme.fg, fontFamily: FONTS.ui, fontSize: 16 }}>✓ {t('audio.saved')}</Text>
                    <Pressable onPress={unsave} hitSlop={10} accessibilityRole="button">
                      <Text style={{ color: theme.muted, fontFamily: FONTS.uiBold, fontSize: 15 }}>{t('audio.remove')}</Text>
                    </Pressable>
                  </View>
                ) : offline === 'saving' ? (
                  <View style={[styles.offBtn, { borderColor: theme.brass, overflow: 'hidden' }]}>
                    <View style={[StyleSheet.absoluteFill, { width: `${pct}%`, backgroundColor: theme.brassSoft }]} />
                    <Text style={{ color: theme.fg, fontFamily: FONTS.uiBold, fontSize: 16 }}>{t('audio.saving', { p: pct })}</Text>
                  </View>
                ) : (
                  <Pressable onPress={save} accessibilityRole="button" style={({ pressed }) => [styles.offBtn, { borderColor: theme.line, justifyContent: 'center' }, pressed && { opacity: 0.6 }]}>
                    <Text style={{ color: theme.fg, fontFamily: FONTS.uiBold, fontSize: 16 }}>⤓  {t('audio.save')}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            {msg ? <Text style={{ color: theme.brass, fontFamily: FONTS.ui, fontSize: 13, textAlign: 'center' }}>{msg}</Text> : null}
            {hasBismillahHeader(surah) && <Text style={[styles.bismillah, { color: theme.brass }]}>{BISMILLAH}</Text>}
          </View>
        }
        renderItem={({ item }) => {
          const marked = isMarked(surah, item.a);
          const sel = selected === item.a;
          const now = nowA === item.a;
          return (
            <Pressable onPress={() => setSelected(sel ? null : item.a)} onLongPress={() => setShareAyah(item.a)} delayLongPress={350}
              style={[styles.ayah, { borderBottomColor: theme.line }, sel && { backgroundColor: theme.surface }, now && { backgroundColor: theme.brassSoft, borderLeftWidth: 3, borderLeftColor: theme.brass, paddingLeft: 8 }]}>
              <Text style={[styles.ayahAr, { color: theme.fg, fontSize: 27 * scale, lineHeight: 52 * scale }]}>
                {item.text} <Text style={{ color: theme.brass }}>﴿{arabicNumber(item.a)}﴾</Text>
              </Text>
              {trs.map(({ l, text }) => (l === 'ur' ? (
                <Text key={l} style={[styles.ayahTr, styles.ur, { color: theme.muted, fontSize: 16.5 * scale, lineHeight: 28 * scale }]}>
                  {text[item.a - 1]}
                </Text>
              ) : (
                <Text key={l} style={[styles.ayahTr, { color: theme.muted, fontSize: 15.5 * scale, lineHeight: (l === 'bn' ? 25 : 23) * scale }]}>
                  {`${item.a}. `}{text[item.a - 1]}
                </Text>
              )))}
              {(sel || marked) && (
                <View style={styles.ayahTools}>
                  <Text style={{ color: theme.muted, fontFamily: FONTS.ui, fontSize: 13 }}>{surah}:{item.a}</Text>
                  <View style={{ flexDirection: 'row', gap: 18 }}>
                    {canRecite() && (
                      <Pressable onPress={() => { setMsg(null); recite(surah, item.a); }} hitSlop={8} accessibilityRole="button"
                        style={[styles.playFrom, { borderColor: theme.brass, backgroundColor: theme.brassSoft }]}>
                        <Text style={{ color: theme.fg, fontFamily: FONTS.uiBold, fontSize: 15 }}>{'▶\uFE0E  '}{t('audio.playFrom')}</Text>
                      </Pressable>
                    )}
                    <Pressable onPress={() => setShareAyah(item.a)} hitSlop={8} accessibilityRole="button">
                      <Text style={{ color: theme.fg, fontFamily: FONTS.uiBold, fontSize: 14 }}>↗ {t('share.button')}</Text>
                    </Pressable>
                    <Pressable onPress={() => toggleMark(surah, item.a)} hitSlop={8}>
                      <Text style={{ color: marked ? theme.brass : theme.fg, fontFamily: FONTS.uiBold, fontSize: 14 }}>
                        {marked ? '★ ' + t('quran.bookmarked') : '☆ ' + t('quran.bookmark')}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              )}
            </Pressable>
          );
        }}
        ListFooterComponent={
          <View style={{ alignItems: 'center', gap: 12, paddingVertical: 24 }}>
            <Text style={{ color: theme.muted, fontFamily: FONTS.ui, fontSize: 13, textAlign: 'center' }}>{t('quran.credit')}</Text>
            {canRecite() && <Text style={{ color: theme.muted, fontFamily: FONTS.ui, fontSize: 13, textAlign: 'center' }}>{t('audio.credit')}</Text>}
            {onNext && (
              <Pressable onPress={onNext} style={[styles.next, { backgroundColor: theme.brass }]}>
                <Text style={{ color: theme.bg, fontFamily: FONTS.uiBold, fontSize: 16 }}>{t('quran.nextSurah', { name: surahInfo(surah + 1).name })}</Text>
              </Pressable>
            )}
          </View>
        }
      />
    </>
  );
}

function Card({ theme, title, sub, onPress, accent }) {
  return (
    <Pressable onPress={onPress} style={[styles.box, { backgroundColor: accent ? theme.brassSoft : theme.surface, borderColor: accent ? theme.brass : theme.line }]}>
      <Text style={{ color: theme.fg, fontFamily: FONTS.uiBold, fontSize: 17 }}>{title}</Text>
      <Text style={{ color: theme.muted, fontFamily: FONTS.ui, fontSize: 14 }}>{sub}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  title: { fontFamily: FONTS.numMed, fontSize: 26 },
  pill: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1 },
  box: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 4 },
  lbl: { fontFamily: FONTS.uiBold, fontSize: 12.5, letterSpacing: 1.1, marginBottom: 4 },
  markRow: { paddingVertical: 6 },
  search: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontFamily: FONTS.ui, fontSize: 16 },
  surahRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  num: { width: 36, height: 36, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '45deg' }] },
  surahAr: { fontFamily: FONTS.ar, fontSize: 21, writingDirection: 'rtl' },
  surahHead: { alignItems: 'center', gap: 4, paddingVertical: 16 },
  surahTitleAr: { fontFamily: FONTS.ar, fontSize: 32, lineHeight: 52 },
  bismillah: { fontFamily: FONTS.ar, fontSize: 26, lineHeight: 50, marginTop: 10 },
  ayah: { paddingVertical: 14, gap: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderRadius: 8 },
  ayahAr: { fontFamily: FONTS.ar, textAlign: 'right', writingDirection: 'rtl' },
  ayahTr: { fontFamily: FONTS.ui },
  ur: { textAlign: 'right', writingDirection: 'rtl', fontFamily: undefined },
  audioBox: { alignSelf: 'stretch', gap: 10, marginTop: 14 },
  listenBtn: { height: 64, borderRadius: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14 },
  offBtn: { height: 52, borderRadius: 16, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18 },
  playFrom: { borderWidth: 1, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14, marginVertical: -6 },
  ayahTools: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  next: { paddingVertical: 12, paddingHorizontal: 20, borderRadius: 999 },
  menu: { position: 'absolute', minWidth: 200, borderWidth: 1, borderRadius: 14, paddingVertical: 6, zIndex: 10, elevation: 8, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
  menuRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 16, paddingVertical: 11, paddingHorizontal: 16 },
});

import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Modal, ScrollView } from 'react-native';
import { subscribe, toggle, step, stop, setRepeat, REPEATS, RECITER } from '../lib/recitation';
import { surahInfo, arabic, arabicNumber } from '../lib/quran';
import { t } from '../i18n';
import { FONTS } from '../theme';
import { ORIENTATIONS, useLayout } from '../lib/layout';

export function useRecitation() {
  const [rs, setRs] = useState(null);
  useEffect(() => subscribe(setRs), []);
  return rs;
}

// Bottom bar in the Quran screens while a recitation is playing or paused.
// Tapping it opens the full "Now reciting" panel.
export default function RecitePlayer({ theme, onOpen }) {
  const { side: panelSide } = useLayout(0, 760); // centred panel on tablets
  const rs = useRecitation();
  const [full, setFull] = useState(false);
  if (!rs || !rs.active || !rs.s) return null;
  const info = surahInfo(rs.s);
  const busy = rs.buffering && rs.playing;
  return (
    <>
      <View style={[styles.bar, { left: panelSide + 10, right: panelSide + 10, backgroundColor: theme.surface, borderColor: theme.brass }]}>
        <Pressable onPress={() => setFull(true)} style={styles.barText} accessibilityRole="button" accessibilityLabel={`${t('audio.nowReciting')}: ${info.name} ${rs.s}:${rs.a}`}>
          <Text numberOfLines={1} style={{ color: theme.fg, fontFamily: FONTS.uiBold, fontSize: 18 }}>{info.name}</Text>
          <Text numberOfLines={1} style={{ color: theme.muted, fontFamily: FONTS.ui, fontSize: 14.5, marginTop: 2 }}>
            {rs.s}:{rs.a}{rs.repeat > 1 ? `  ·  ↻ ×${rs.repeat}` : ''}{busy ? '  ·  …' : ''}
          </Text>
        </Pressable>
        <Round size={48} label={"⏮\uFE0E"} a11y={t('audio.prev')} onPress={() => step(-1)} theme={theme} />
        <Round size={58} main label={rs.playing ? '❚❚' : '▶\uFE0E'} a11y={rs.playing ? t('audio.pause') : t('audio.listen')} onPress={toggle} theme={theme} />
        <Round size={48} label={"⏭\uFE0E"} a11y={t('audio.next')} onPress={() => step(1)} theme={theme} />
      </View>

      <Modal visible={full} transparent animationType="slide" onRequestClose={() => setFull(false)} supportedOrientations={ORIENTATIONS}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.45)' }]} onPress={() => setFull(false)} accessibilityLabel={t('common.done')} />
        <View style={[styles.sheet, { left: panelSide, right: panelSide, backgroundColor: theme.bg, borderColor: theme.line }]}>
          <Pressable onPress={() => setFull(false)} hitSlop={12} style={styles.grab} accessibilityRole="button" accessibilityLabel={t('common.done')}>
            <View style={[styles.grabBar, { backgroundColor: theme.line }]} />
          </Pressable>

          <Text style={{ color: theme.muted, fontFamily: FONTS.uiBold, fontSize: 13, letterSpacing: 1.4, textAlign: 'center' }}>
            {t('audio.nowReciting').toUpperCase()}
          </Text>
          <Pressable onPress={() => { setFull(false); onOpen && onOpen(rs.s, rs.a); }} accessibilityRole="button">
            <Text style={{ color: theme.fg, fontFamily: FONTS.numMed, fontSize: 30, textAlign: 'center', marginTop: 6 }}>{info.name}</Text>
            <Text style={{ color: theme.brass, fontFamily: FONTS.uiBold, fontSize: 17, textAlign: 'center', marginTop: 4 }}>
              {rs.s}:{rs.a} / {info.verses}
            </Text>
          </Pressable>

          <View style={[styles.verseBox, { backgroundColor: theme.surface, borderColor: theme.line }]}>
            <ScrollView contentContainerStyle={{ paddingVertical: 4 }}>
              <Text style={{ color: theme.fg, fontFamily: FONTS.ar, fontSize: 30, lineHeight: 56, textAlign: 'center', writingDirection: 'rtl' }}>
                {arabic(rs.s)[rs.a - 1]} <Text style={{ color: theme.brass }}>﴿{arabicNumber(rs.a)}﴾</Text>
              </Text>
            </ScrollView>
          </View>
          <Text style={{ color: theme.muted, fontFamily: FONTS.ui, fontSize: 15, textAlign: 'center' }}>{RECITER.name}</Text>

          <View style={styles.controls}>
            <Round size={64} label={"⏮\uFE0E"} a11y={t('audio.prev')} onPress={() => step(-1)} theme={theme} big />
            <Round size={88} main label={rs.playing ? '❚❚' : '▶\uFE0E'} a11y={rs.playing ? t('audio.pause') : t('audio.listen')} onPress={toggle} theme={theme} big />
            <Round size={64} label={"⏭\uFE0E"} a11y={t('audio.next')} onPress={() => step(1)} theme={theme} big />
          </View>

          <Text style={{ color: theme.muted, fontFamily: FONTS.uiBold, fontSize: 14, marginBottom: 10 }}>{t('audio.repeatEach')}</Text>
          <View style={styles.repeatRow}>
            {REPEATS.map((r) => {
              const on = rs.repeat === r;
              return (
                <Pressable key={r} onPress={() => setRepeat(r)} accessibilityRole="button" accessibilityState={{ selected: on }}
                  style={[styles.repeat, { borderColor: on ? theme.brass : theme.line, backgroundColor: on ? theme.brassSoft : 'transparent' }]}>
                  <Text style={{ color: theme.fg, fontFamily: on ? FONTS.uiBold : FONTS.ui, fontSize: 18 }}>×{r}</Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable onPress={() => { setFull(false); stop(); }} accessibilityRole="button"
            style={[styles.stop, { borderColor: theme.line }]}>
            <Text style={{ color: theme.fg, fontFamily: FONTS.uiBold, fontSize: 17 }}>■  {t('audio.stop')}</Text>
          </Pressable>
        </View>
      </Modal>
    </>
  );
}

function Round({ size, main, label, a11y, onPress, theme, big }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button" accessibilityLabel={a11y}
      style={({ pressed }) => [{
        width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center',
        backgroundColor: main ? theme.brass : 'transparent', borderWidth: main ? 0 : 1, borderColor: theme.line,
      }, pressed && { opacity: 0.6 }]}>
      <Text style={{ color: main ? theme.bg : theme.fg, fontSize: main ? (big ? 32 : 22) : (big ? 24 : 18), fontFamily: FONTS.uiBold }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute', left: 10, right: 10, bottom: 14, minHeight: 80, flexDirection: 'row', alignItems: 'center', gap: 10,
    borderWidth: 1.5, borderRadius: 24, paddingVertical: 11, paddingLeft: 18, paddingRight: 11,
    elevation: 10, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 6 },
  },
  barText: { flex: 1, minWidth: 0, paddingVertical: 4 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, paddingHorizontal: 22, paddingBottom: 38, paddingTop: 8 },
  grab: { alignItems: 'center', paddingVertical: 10 },
  grabBar: { width: 44, height: 5, borderRadius: 3 },
  verseBox: { maxHeight: 210, borderWidth: 1, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10, marginTop: 18, marginBottom: 10 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 26, marginVertical: 22 },
  repeatRow: { flexDirection: 'row', gap: 10 },
  repeat: { flex: 1, height: 52, borderRadius: 16, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  stop: { marginTop: 18, height: 54, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});

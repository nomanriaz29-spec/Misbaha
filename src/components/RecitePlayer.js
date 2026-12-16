import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { subscribe, toggle, step, stop, nextRepeat, RECITER } from '../lib/recitation';
import { surahInfo } from '../lib/quran';
import { t } from '../i18n';
import { FONTS } from '../theme';

export function useRecitation() {
  const [rs, setRs] = useState(null);
  useEffect(() => subscribe(setRs), []);
  return rs;
}

// Small bar at the bottom of the Quran screens while a recitation is playing or paused.
export default function RecitePlayer({ theme, onOpen }) {
  const rs = useRecitation();
  if (!rs || !rs.active || !rs.s) return null;
  const info = surahInfo(rs.s);
  return (
    <View style={[styles.bar, { backgroundColor: theme.surface, borderColor: theme.brass }]}>
      <Pressable onPress={() => onOpen && onOpen(rs.s, rs.a)} style={{ flex: 1, minWidth: 0 }} accessibilityRole="button">
        <Text numberOfLines={1} style={{ color: theme.fg, fontFamily: FONTS.uiBold, fontSize: 15 }}>
          {info.name} · {rs.s}:{rs.a}{rs.buffering && rs.playing ? ' …' : ''}
        </Text>
        <Text numberOfLines={1} style={{ color: theme.muted, fontFamily: FONTS.ui, fontSize: 12.5 }}>{RECITER.name}</Text>
      </Pressable>
      <Pressable onPress={nextRepeat} hitSlop={6} accessibilityRole="button" accessibilityLabel={`${t('audio.repeat')} ×${rs.repeat}`}
        style={[styles.chip, { borderColor: rs.repeat > 1 ? theme.brass : theme.line }, rs.repeat > 1 && { backgroundColor: theme.brassSoft }]}>
        <Text style={{ color: theme.fg, fontFamily: FONTS.uiBold, fontSize: 13 }}>↻ ×{rs.repeat}</Text>
      </Pressable>
      <Btn label="⏮" a11y={t('audio.prev')} onPress={() => step(-1)} theme={theme} />
      <Pressable onPress={toggle} accessibilityRole="button" accessibilityLabel={rs.playing ? t('audio.pause') : t('audio.listen')}
        style={[styles.play, { backgroundColor: theme.brass }]}>
        <Text style={{ color: theme.bg, fontSize: 18, fontFamily: FONTS.uiBold }}>{rs.playing ? '❚❚' : '▶'}</Text>
      </Pressable>
      <Btn label="⏭" a11y={t('audio.next')} onPress={() => step(1)} theme={theme} />
      <Btn label="✕" a11y={t('audio.stop')} onPress={stop} theme={theme} />
    </View>
  );
}

function Btn({ label, a11y, onPress, theme }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button" accessibilityLabel={a11y} style={styles.btn}>
      <Text style={{ color: theme.fg, fontSize: 17 }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 10, right: 10, bottom: 14, flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 18, paddingVertical: 10, paddingLeft: 14, paddingRight: 8, elevation: 8, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
  chip: { borderWidth: 1, borderRadius: 999, paddingVertical: 4, paddingHorizontal: 8 },
  btn: { width: 30, height: 36, alignItems: 'center', justifyContent: 'center' },
  play: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});

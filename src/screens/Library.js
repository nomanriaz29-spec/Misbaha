import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Sheet, { Group } from '../components/Sheet';
import { DHIKR, SETS, ONES } from '../data/adhkar';
import { setName, setSub, dhikrMeaning, dhikrName, nameMeaning } from '../lib/recommend';
import { NAMES, NAME_TARGET } from '../data/names';
import { t, getLang, isRTL } from '../i18n';
import { FONTS } from '../theme';

export default function Library({ visible, onClose, onChoose, progress, custom, onAddCustom, onEditCustom, theme }) {
  const lang = getLang();
  const [showNames, setShowNames] = useState(false);
  const Row = ({ k, first, children, onLongPress }) => (
    <Pressable
      onPress={() => onChoose(k)}
      onLongPress={onLongPress}
      style={[styles.row, { borderTopColor: theme.line, borderTopWidth: first ? 0 : 1 }, progress.cur === k && { backgroundColor: theme.brassSoft }]}
    >
      {children}
    </Pressable>
  );
  const countText = (n, c) => (n ? (c ? `${c} / ${n}` : `×${n}`) : c ? String(c) : t('library.open'));

  return (
    <Sheet visible={visible} title={t('nav.adhkar')} onClose={onClose} theme={theme}>
      <Group label={t('library.yours')} theme={theme}>
        {custom.map((d, i) => {
          const key = 'my:' + d.id;
          const c = progress.prog[key]?.c || 0;
          return (
            <Row key={d.id} k={key} first={i === 0} onLongPress={() => onEditCustom(d)}>
              {d.ar ? <Text style={[styles.ar, { color: theme.fg }]}>{d.ar}</Text> : null}
              <View style={styles.line}>
                <Text style={[styles.t, { color: theme.fg, flex: 1 }]} numberOfLines={2}>{d.tr || dhikrName(d)}</Text>
                <Text style={[styles.c, { color: c ? theme.brass : theme.muted }]}>{countText(d.n, c)}</Text>
                <Pressable onPress={() => onEditCustom(d)} hitSlop={10} accessibilityLabel={t('custom.edit')}>
                  <Text style={{ color: theme.muted, fontSize: 18 }}>✎</Text>
                </Pressable>
              </View>
              {d.en ? <Text style={[styles.s, { color: theme.muted }]}>{d.en}</Text> : null}
            </Row>
          );
        })}
        <Pressable onPress={onAddCustom} style={[styles.row, styles.add, { borderTopColor: theme.line, borderTopWidth: custom.length ? 1 : 0 }]}>
          <Text style={[styles.t, { color: theme.brass }]}>＋ {t('custom.add')}</Text>
          {!custom.length && <Text style={[styles.s, { color: theme.muted }]}>{t('custom.addHint')}</Text>}
        </Pressable>
      </Group>

      <Group label={t('library.routines')} theme={theme}>
        {Object.entries(SETS).map(([id, s], i) => {
          const p = progress.prog['set:' + id];
          const started = p && (p.step || p.c);
          return (
            <Row key={id} k={'set:' + id} first={i === 0}>
              <View style={styles.line}>
                <Text style={[styles.t, { color: theme.fg, flex: 1 }]}>{setName(id)}</Text>
                <Text style={[styles.c, { color: started ? theme.brass : theme.muted }]}>
                  {started ? t('library.stepOf', { n: p.step + 1, of: s.steps.length }) : t('library.steps', { n: s.steps.length })}
                </Text>
              </View>
              <Text style={[styles.s, { color: theme.muted }]}>{setSub(id)}</Text>
            </Row>
          );
        })}
      </Group>

      <Group label={t('names.title')} theme={theme}>
        {(() => {
          const p = progress.prog['set:names'];
          const started = p && (p.step || p.c);
          return (
            <Row k="set:names" first>
              <View style={styles.line}>
                <Text style={[styles.t, { color: theme.fg, flex: 1 }]}>{t('names.recite')}</Text>
                <Text style={[styles.c, { color: started ? theme.brass : theme.muted }]}>{started ? `${p.step + 1} / ${NAMES.length}` : NAMES.length}</Text>
              </View>
              <Text style={[styles.s, { color: theme.muted }]}>{t('names.allSub')}</Text>
            </Row>
          );
        })()}
        <Pressable onPress={() => setShowNames(!showNames)} accessibilityRole="button" accessibilityState={{ expanded: showNames }}
          style={[styles.row, { borderTopColor: theme.line, borderTopWidth: 1 }]}>
          <Text style={[styles.t, { color: theme.brass }]}>{showNames ? t('names.hide') : t('names.show')} {showNames ? '▴' : '▾'}</Text>
        </Pressable>
        {showNames && NAMES.map(([ar, tr], i) => {
          const key = 'name:' + (i + 1);
          const c = progress.prog[key]?.c || 0;
          const meaning = nameMeaning(i + 1);
          return (
            <Row key={key} k={key}>
              <View style={styles.line}>
                <Text style={[styles.num, { color: theme.brass }]}>{i + 1}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.t, { color: theme.fg }]}>{tr}</Text>
                  {meaning ? <Text style={[styles.s, { color: theme.muted }]}>{meaning}</Text> : null}
                </View>
                <Text style={[styles.nameAr, { color: theme.fg }]}>{ar}</Text>
              </View>
              {c ? <Text style={[styles.c, { color: theme.brass }]}>{`${c} / ${NAME_TARGET}`}</Text> : null}
            </Row>
          );
        })}
        <Text style={[styles.s, styles.source, { color: theme.muted }]}>{t('names.source')}</Text>
      </Group>

      <Group label={t('library.tasbeeh')} theme={theme}>
        {ONES.map((id, i) => {
          const d = DHIKR[id];
          const c = progress.prog['one:' + id]?.c || 0;
          const meaning = dhikrMeaning(id);
          return (
            <Row key={id} k={'one:' + id} first={i === 0}>
              <Text style={[styles.ar, { color: theme.fg }]}>{d.ar}</Text>
              <View style={styles.line}>
                <Text style={[styles.t, { color: theme.fg, flex: 1 }]}>{!isRTL() ? (id === 'free' && lang !== 'en' ? t('library.free') : d.tr) : id === 'free' ? t('library.free') : ''}</Text>
                <Text style={[styles.c, { color: c ? theme.brass : theme.muted }]}>{countText(d.n, c)}</Text>
              </View>
              {meaning ? <Text style={[styles.s, { color: theme.muted }]}>{meaning}</Text> : null}
            </Row>
          );
        })}
      </Group>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: 13, paddingHorizontal: 14, gap: 4 },
  add: { gap: 3 },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  t: { fontFamily: FONTS.uiBold, fontSize: 17 },
  c: { fontFamily: FONTS.ui, fontSize: 14, fontVariant: ['tabular-nums'] },
  s: { fontFamily: FONTS.ui, fontSize: 14, lineHeight: 20.5 },
  ar: { fontFamily: FONTS.ar, fontSize: 24, lineHeight: 38, textAlign: 'right', writingDirection: 'rtl' },
  nameAr: { fontFamily: FONTS.ar, fontSize: 22, lineHeight: 36, writingDirection: 'rtl' },
  num: { fontFamily: FONTS.ui, fontSize: 13, minWidth: 22, fontVariant: ['tabular-nums'] },
  source: { paddingHorizontal: 14, paddingBottom: 12, fontSize: 12.5 },
});

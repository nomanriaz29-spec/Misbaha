import React, { useState } from 'react';
import { Modal, View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t, isRTL } from '../i18n';
import { FONTS } from '../theme';

// A short tour of every feature: shown once to new people after onboarding, and any time from
// Settings › How to use Ratb. One card per feature, with Back / Next and Skip.
const PAGES = [
  { icon: '📿', key: 'count' },
  { icon: '✨', key: 'adhkar' },
  { icon: '🌙', key: 'pocket' },
  { icon: '🕰️', key: 'prayers' },
  { icon: '🕌', key: 'mosque' },
  { icon: '📖', key: 'quran' },
  { icon: '📱', key: 'widgets' },
  { icon: '⚙️', key: 'settings' },
];

export default function Guide({ visible, onClose, theme }) {
  const [i, setI] = useState(0);
  const page = PAGES[i];
  const last = i === PAGES.length - 1;
  const close = () => { onClose(); setTimeout(() => setI(0), 300); };
  if (!visible) return null;
  return (
    <Modal visible animationType="slide" onRequestClose={close} presentationStyle="fullScreen">
      <SafeAreaView style={[styles.wrap, { backgroundColor: theme.bg }]}>
        <View style={styles.top}>
          <Text style={[styles.step, { color: theme.muted }]}>{t('guide.step', { n: i + 1, of: PAGES.length })}</Text>
          {!last ? (
            <Pressable onPress={close} hitSlop={12} accessibilityRole="button">
              <Text style={[styles.skip, { color: theme.muted }]}>{t('guide.skip')}</Text>
            </Pressable>
          ) : <View />}
        </View>

        <ScrollView contentContainerStyle={styles.body} bounces={false}>
          <View style={[styles.badge, { backgroundColor: theme.surface, borderColor: theme.line }]}>
            <Text style={styles.icon}>{page.icon}</Text>
          </View>
          <Text style={[styles.title, { color: theme.fg }]}>{t(`guide.${page.key}.title`)}</Text>
          {t(`guide.${page.key}.body`).split('\n').map((line, n) => (
            <View key={n} style={[styles.point, isRTL() && { flexDirection: 'row-reverse' }]}>
              <Text style={[styles.dot, { color: theme.brass }]}>•</Text>
              <Text style={[styles.text, { color: theme.fg, textAlign: isRTL() ? 'right' : 'left' }]}>{line}</Text>
            </View>
          ))}
        </ScrollView>

        <View style={styles.dots}>
          {PAGES.map((p, n) => (
            <Pressable key={p.key} onPress={() => setI(n)} hitSlop={6}
              style={[styles.pip, { backgroundColor: n === i ? theme.brass : theme.line, width: n === i ? 18 : 7 }]} />
          ))}
        </View>
        <View style={styles.btns}>
          {i > 0 ? (
            <Pressable onPress={() => setI(i - 1)} accessibilityRole="button" style={[styles.secondary, { borderColor: theme.line }]}>
              <Text style={[styles.secondaryT, { color: theme.fg }]}>{t('guide.back')}</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={() => (last ? close() : setI(i + 1))} accessibilityRole="button" style={[styles.primary, { backgroundColor: theme.brass }]}>
            <Text style={[styles.primaryT, { color: theme.bg }]}>{last ? t('guide.done') : t('guide.next')}</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: 22 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10 },
  step: { fontFamily: FONTS.ui, fontSize: 14, letterSpacing: 0.6 },
  skip: { fontFamily: FONTS.ui, fontSize: 16 },
  body: { flexGrow: 1, justifyContent: 'center', gap: 14, paddingVertical: 24 },
  badge: { alignSelf: 'center', width: 104, height: 104, borderRadius: 52, borderWidth: 1, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  icon: { fontSize: 50 },
  title: { fontFamily: FONTS.numMed, fontSize: 28, textAlign: 'center', marginBottom: 6 },
  point: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  dot: { fontSize: 20, lineHeight: 25 },
  text: { flex: 1, fontFamily: FONTS.ui, fontSize: 16.5, lineHeight: 25 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingBottom: 16 },
  pip: { height: 7, borderRadius: 4 },
  btns: { flexDirection: 'row', gap: 10, paddingBottom: 14 },
  primary: { flex: 2, borderRadius: 999, paddingVertical: 15, alignItems: 'center' },
  primaryT: { fontFamily: FONTS.uiBold, fontSize: 17 },
  secondary: { flex: 1, borderRadius: 999, borderWidth: 1, paddingVertical: 15, alignItems: 'center' },
  secondaryT: { fontFamily: FONTS.ui, fontSize: 16 },
});

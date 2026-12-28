import React from 'react';
import { Modal, View, Text, Pressable, StyleSheet } from 'react-native';
import { t } from '../i18n';
import { FONTS } from '../theme';
import { ORIENTATIONS } from '../lib/layout';

// "A new version is out" card (store update), and a small "Update ready · Restart" bar (over-the-air fix).
export function StoreUpdateCard({ info, onUpdate, onLater, theme }) {
  if (!info) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={info.force ? undefined : onLater} supportedOrientations={ORIENTATIONS}>
      <View style={styles.dim}>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.line }]}>
          <Text style={[styles.title, { color: theme.fg }]}>{t('update.title')}</Text>
          <Text style={[styles.body, { color: theme.muted }]}>
            {t(info.force ? 'update.bodyForce' : 'update.body', { v: info.latest })}
          </Text>
          {info.notes ? <Text style={[styles.body, { color: theme.fg }]}>{info.notes}</Text> : null}
          <Pressable onPress={onUpdate} accessibilityRole="button" style={({ pressed }) => [styles.primary, { backgroundColor: theme.brass }, pressed && { opacity: 0.7 }]}>
            <Text style={[styles.primaryT, { color: theme.bg }]}>{t('update.now')}</Text>
          </Pressable>
          {!info.force && (
            <Pressable onPress={onLater} accessibilityRole="button" hitSlop={8} style={styles.later}>
              <Text style={[styles.laterT, { color: theme.muted }]}>{t('update.later')}</Text>
            </Pressable>
          )}
        </View>
      </View>
    </Modal>
  );
}

export function OtaReadyBar({ visible, onRestart, theme }) {
  if (!visible) return null;
  return (
    <Pressable onPress={onRestart} accessibilityRole="button" style={({ pressed }) => [styles.bar, { backgroundColor: theme.brass }, pressed && { opacity: 0.8 }]}>
      <Text style={[styles.barT, { color: theme.bg }]}>{t('update.ready')}</Text>
      <Text style={[styles.barT, { color: theme.bg, fontFamily: FONTS.uiBold }]}>{t('update.restart')} ›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  dim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 360, borderRadius: 22, borderWidth: 1, padding: 22, gap: 12 },
  title: { fontFamily: FONTS.uiBold, fontSize: 20 },
  body: { fontFamily: FONTS.ui, fontSize: 15.5, lineHeight: 22 },
  primary: { marginTop: 6, borderRadius: 999, paddingVertical: 14, alignItems: 'center' },
  primaryT: { fontFamily: FONTS.uiBold, fontSize: 16.5 },
  later: { alignItems: 'center', paddingVertical: 6 },
  laterT: { fontFamily: FONTS.ui, fontSize: 15 },
  bar: { position: 'absolute', left: 16, right: 16, bottom: 96, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  barT: { fontFamily: FONTS.ui, fontSize: 15 },
});

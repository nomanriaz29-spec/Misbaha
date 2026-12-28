import React, { useEffect, useRef } from 'react';
import { Modal, View, Text, Pressable, StyleSheet, Platform, BackHandler, StatusBar } from 'react-native';
import { startVolumeCounting, hasVolumeCounting } from '../../modules/ratb-keys';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '../i18n';
import { FONTS } from '../theme';
import { ORIENTATIONS } from '../lib/layout';

// Count without looking: a black, full-screen tap area (saves battery on OLED screens).
// Every tap gives a firm buzz, every 33 a double buzz, and the target a long pattern
// (handled by the counter). Hold anywhere for 1.5 seconds, or tap Done, to leave.
// The volume buttons count too, only while pocket mode is open. On Android that needs the app's own
// window, so there it is drawn as a full-screen layer instead of a Modal (a Modal is a separate
// window that gets the key presses). On iPhone the Modal stays.
const VOLUME = hasVolumeCounting();
const LAYER = Platform.OS === 'android' && VOLUME;

export default function PocketMode({ visible, onClose, onTap, count, target, name, done }) {
  const insets = useSafeAreaInsets();
  const held = useRef(false);
  const tapRef = useRef(onTap);
  tapRef.current = onTap;

  useEffect(() => {
    if (!visible || !VOLUME) return undefined;
    const stop = startVolumeCounting(() => tapRef.current());
    const back = LAYER ? BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; }) : null;
    return () => { stop(); back?.remove(); };
  }, [visible]);

  const body = (
      <Pressable
        style={styles.wrap}
        onPressIn={() => { held.current = false; }}
        onPress={() => { if (!held.current) onTap(); }}
        onLongPress={() => { held.current = true; onClose(); }}
        delayLongPress={1500}
        accessibilityRole="button"
        accessibilityLabel={t('pocket.a11y')}
      >
        <View style={[styles.top, { paddingTop: insets.top + 12 }]}>
          <Text style={styles.hint}>{t('pocket.title')}</Text>
          <Pressable onPress={onClose} hitSlop={12} style={styles.done} accessibilityRole="button">
            <Text style={styles.doneTxt}>{t('common.done')}</Text>
          </Pressable>
        </View>
        <View style={styles.center} pointerEvents="none">
          <Text style={styles.count}>{count}</Text>
          <Text style={styles.sub} numberOfLines={1}>
            {done ? t('counter.complete') : target > 0 ? t('counter.of', { n: target }) : name}
          </Text>
        </View>
        <Text style={[styles.foot, { paddingBottom: insets.bottom + 18 }]}>{t('pocket.foot')}{VOLUME ? ' ' + t('pocket.volume') : ''}</Text>
      </Pressable>
  );

  if (LAYER) {
    if (!visible) return null;
    return (
      <View style={styles.layer}>
        <StatusBar hidden />
        {body}
      </View>
    );
  }
  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent supportedOrientations={ORIENTATIONS}>
      {body}
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#000' },
  layer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 100, elevation: 100, backgroundColor: '#000' },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20 },
  hint: { color: '#4A5654', fontFamily: FONTS.ui, fontSize: 14 },
  done: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: '#243634' },
  doneTxt: { color: '#8FA29D', fontFamily: FONTS.ui, fontSize: 15 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  count: { color: '#3D4B49', fontFamily: FONTS.num, fontSize: 120, fontVariant: ['tabular-nums'] },
  sub: { color: '#3D4B49', fontFamily: FONTS.ui, fontSize: 15, letterSpacing: 1 },
  foot: { color: '#33403E', fontFamily: FONTS.ui, fontSize: 13, textAlign: 'center', paddingHorizontal: 30 },
});

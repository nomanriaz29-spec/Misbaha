import React, { useRef, useState } from 'react';
import { Modal, View, Text, Pressable, StyleSheet, Share, ScrollView, useWindowDimensions } from 'react-native';
import Svg, { Defs, RadialGradient, Stop, Rect, Circle, Line, Ellipse } from 'react-native-svg';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { SafeAreaView } from 'react-native-safe-area-context';
import { arabic, translation, arabicNumber } from '../lib/quran';
import { verseLabel } from '../lib/verseOfDay';
import { t, getLang } from '../i18n';
import { FONTS } from '../theme';
import { ORIENTATIONS } from '../lib/layout';

// A verse as a shareable picture: Arabic, one translation, the reference and a small Ratb mark.
// Always drawn in the dark brand colours so it looks the same whatever the phone's theme.
const C = { bg: '#0F1A19', glow: '#1D3A35', fg: '#E9E5D9', muted: '#A9B8B3', brass: '#D6A651', line: '#2A3D3B' };
const W = 320; // card width in points; the picture is saved at 1080 px wide
const APP_LINK = 'https://apps.apple.com/app/id6832455721';

// Font sizes step down as the verse gets longer; very long verses get a taller (story-shaped) card.
export function cardLayout(arLen, trLen) {
  const total = arLen + trLen * 0.55;
  const tall = total > 520;
  const ar = arLen < 70 ? 30 : arLen < 140 ? 26 : arLen < 260 ? 22 : arLen < 420 ? 19 : arLen < 700 ? 16 : 13.5;
  const tr = trLen < 120 ? 16 : trLen < 260 ? 14.5 : trLen < 480 ? 13 : trLen < 800 ? 11.5 : 10.5;
  return { tall, h: tall ? Math.round(W * 16 / 9) : Math.round(W * 5 / 4), ar, tr };
}

function Mark() {
  // A small bead ring, the same motif as the app icon.
  const beads = [];
  for (let i = 0; i < 21; i++) {
    const a = ((-90 + (360 / 22.8) * (1.4 + i)) * Math.PI) / 180;
    beads.push(<Circle key={i} cx={20 + 15 * Math.cos(a)} cy={20 + 15 * Math.sin(a)} r={1.7} fill={C.brass} />);
  }
  return (
    <Svg width={22} height={22} viewBox="0 0 40 40">
      {beads}
      <Line x1="20" y1="5" x2="20" y2="1" stroke={C.brass} strokeWidth="1.2" />
      <Ellipse cx="20" cy="7" rx="1.6" ry="2.6" fill={C.brass} />
    </Svg>
  );
}

export default function VerseCard({ verse, trLang, onClose, theme }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const [bodyH, setBodyH] = useState(0); // measured text height: the longest verses make the card taller
  const { height: winH } = useWindowDimensions();
  if (!verse) return null;
  const { s, a } = verse;
  const lang = getLang();
  const ar = arabic(s)[a - 1];
  const tr = trLang && trLang !== 'off' ? (translation(s, trLang === 'both' ? 'en' : trLang) || [])[a - 1] : null;
  const L0 = cardLayout(ar.length, tr ? tr.length : 0);
  const L = { ...L0, h: Math.max(L0.h, Math.ceil(bodyH + 110)) };
  const rtlTr = trLang === 'ur';
  const label = verseLabel(s, a, lang === 'ar' ? 'ar' : lang === 'ur' ? 'ur' : 'en');
  // Fit the preview on screen; the saved picture is always full size.
  const scale = Math.min(1, (winH - 220) / L.h);

  const shareImage = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const uri = await captureRef(ref, { format: 'png', quality: 1, width: 1080, height: Math.round((1080 / W) * L.h), result: 'tmpfile' });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: t('share.title') });
      else await Share.share({ url: uri });
    } catch (e) {
      shareText(); // no picture (for example an old build without the module): share the words instead
    } finally {
      setBusy(false);
    }
  };
  const shareText = () =>
    Share.share({ message: [ar + ' ﴿' + arabicNumber(a) + '﴾', tr, label, t('share.footer') + ' ' + APP_LINK].filter(Boolean).join('\n\n') }).catch(() => {});

  return (
    <Modal visible animationType="slide" transparent onRequestClose={onClose} supportedOrientations={ORIENTATIONS}>
      <SafeAreaView style={[styles.wrap, { backgroundColor: theme.dark ? 'rgba(0,0,0,0.88)' : 'rgba(10,17,16,0.86)' }]}>
        <ScrollView contentContainerStyle={styles.center} bounces={false}>
          <View style={{ width: W * scale, height: L.h * scale }}>
            <View style={{ transform: [{ scale }], transformOrigin: 'top left', width: W, height: L.h }}>
              <View ref={ref} collapsable={false} style={[styles.card, { height: L.h }]}>
                <Svg style={StyleSheet.absoluteFill} width={W} height={L.h}>
                  <Defs>
                    <RadialGradient id="g" cx="50%" cy="28%" r="75%">
                      <Stop offset="0" stopColor={C.glow} />
                      <Stop offset="1" stopColor={C.bg} />
                    </RadialGradient>
                  </Defs>
                  <Rect width={W} height={L.h} fill="url(#g)" />
                  <Rect x={10} y={10} width={W - 20} height={L.h - 20} rx={16} fill="none" stroke={C.line} strokeWidth={1} />
                </Svg>
                <View style={styles.bodyWrap}>
                <View style={styles.body} onLayout={(e) => setBodyH(e.nativeEvent.layout.height)}>
                  <Text style={[styles.ar, { fontSize: L.ar, lineHeight: L.ar * 1.85 }]}>
                    {ar} <Text style={{ color: C.brass }}>﴿{arabicNumber(a)}﴾</Text>
                  </Text>
                  {tr ? <View style={styles.rule} /> : null}
                  {tr ? (
                    <Text style={[styles.tr, { fontSize: L.tr, lineHeight: L.tr * 1.5 }, rtlTr && styles.trRtl]}>{tr}</Text>
                  ) : null}
                  <Text style={styles.ref}>{label}</Text>
                </View>
                </View>
                <View style={styles.foot}>
                  <Mark />
                  <Text style={styles.brand}>Ratb</Text>
                  <Text style={styles.brandSub}>· {t('share.tagline')}</Text>
                </View>
              </View>
            </View>
          </View>

          <View style={styles.btns}>
            <Pressable onPress={shareImage} accessibilityRole="button" style={({ pressed }) => [styles.primary, pressed && { opacity: 0.7 }]}>
              <Text style={styles.primaryT}>{busy ? '…' : t('share.image')}</Text>
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable onPress={shareText} accessibilityRole="button" style={({ pressed }) => [styles.secondary, pressed && { opacity: 0.7 }]}>
                <Text style={styles.secondaryT}>{t('share.text')}</Text>
              </Pressable>
              <Pressable onPress={onClose} accessibilityRole="button" style={({ pressed }) => [styles.secondary, pressed && { opacity: 0.7 }]}>
                <Text style={styles.secondaryT}>{t('common.close')}</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  center: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 20, gap: 18 },
  card: { width: W, backgroundColor: C.bg, overflow: 'hidden' },
  bodyWrap: { flex: 1, justifyContent: 'center' },
  body: { paddingHorizontal: 26, paddingTop: 30, gap: 12 },
  ar: { fontFamily: FONTS.ar, color: C.fg, textAlign: 'center', writingDirection: 'rtl' },
  rule: { alignSelf: 'center', width: 40, height: 1.5, backgroundColor: C.brass, opacity: 0.7 },
  tr: { fontFamily: FONTS.ui, color: C.muted, textAlign: 'center' },
  trRtl: { writingDirection: 'rtl', fontFamily: undefined },
  ref: { fontFamily: FONTS.uiBold, color: C.brass, textAlign: 'center', fontSize: 12.5, letterSpacing: 0.4, marginTop: 4 },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingBottom: 22 },
  brand: { fontFamily: FONTS.numMed, color: C.fg, fontSize: 15 },
  brandSub: { fontFamily: FONTS.ui, color: C.muted, fontSize: 12 },
  btns: { width: W, gap: 10 },
  primary: { backgroundColor: C.brass, borderRadius: 999, paddingVertical: 14, alignItems: 'center' },
  primaryT: { color: C.bg, fontFamily: FONTS.uiBold, fontSize: 17 },
  secondary: { flex: 1, borderWidth: 1, borderColor: C.line, borderRadius: 999, paddingVertical: 12, alignItems: 'center' },
  secondaryT: { color: C.fg, fontFamily: FONTS.ui, fontSize: 15 },
});

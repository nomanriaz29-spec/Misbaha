import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { t } from '../i18n';
import { FONTS } from '../theme';

// Interactive tour of the main screen: dims everything except one real control at a time and
// explains it in a card next to it. The first two steps are hands-on: the highlighted area stays
// tappable, so people really count three times and really press Undo, and the tour moves on by itself.
// Shown once after onboarding, and from Settings › How to use Ratb.
export const TOUR_STEPS = [
  { key: 'count', target: 'ring', interactive: true, taps: 3 },
  { key: 'undo', target: 'undo', interactive: true },
  { key: 'routine', target: 'steps' },
  { key: 'pocket', target: 'pocket' },
  { key: 'adhkar', target: 'adhkar' },
  { key: 'duas', target: 'duas' },
  { key: 'quran', target: 'quran' },
  { key: 'prayers', target: 'prayers' },
  { key: 'qibla', target: 'qibla' },
  { key: 'history', target: 'history' },
  { key: 'settings', target: 'settings' },
];

const PAD = 8; // space around the highlighted control

export default function Tour({ visible, targets, total, onEnd, theme }) {
  const { width: W, height: H } = useWindowDimensions();
  const box = useRef(null); // the overlay itself, to turn window coordinates into overlay coordinates
  const [i, setI] = useState(0);
  const [rect, setRect] = useState(null);
  const startTotal = useRef(total);

  // Steps whose control isn't on screen right now (e.g. no routine open) are skipped while measuring.
  const steps = TOUR_STEPS;
  const step = steps[i];

  useEffect(() => { if (visible) setI(0); }, [visible]);

  // Measure the highlighted control (after layout settles).
  useEffect(() => {
    if (!visible || !step) return undefined;
    startTotal.current = total;
    setRect(null);
    let cancelled = false;
    const measure = (tries = 0) => {
      const node = targets[step.target]?.current;
      if (!node || !box.current) { if (!cancelled) setI((n) => n + 1); return; }
      box.current.measureInWindow((bx, by) => {
        node.measureInWindow((x, y, w, h) => {
          if (cancelled) return;
          if (!w || !h) {
            if (tries < 3) setTimeout(() => measure(tries + 1), 120);
            else setI((n) => n + 1);
            return;
          }
          setRect({ x: x - bx - PAD, y: y - by - PAD, w: w + PAD * 2, h: h + PAD * 2 });
        });
      });
    };
    const id = setTimeout(() => measure(), 250);
    return () => { cancelled = true; clearTimeout(id); };
  }, [visible, i]);

  // Hands-on steps move on by themselves once done.
  useEffect(() => {
    if (!visible || !step || !rect) return;
    if (step.key === 'count' && total - startTotal.current >= step.taps) setTimeout(() => setI((n) => (n === i ? n + 1 : n)), 500);
    if (step.key === 'undo' && total < startTotal.current) setTimeout(() => setI((n) => (n === i ? n + 1 : n)), 400);
  }, [total]);

  useEffect(() => { if (visible && i >= steps.length) onEnd(); }, [i, visible]);

  if (!visible || !step) return null;
  const last = i === steps.length - 1;
  const next = () => (last ? onEnd() : setI(i + 1));
  const r = rect;
  const dim = theme.dark ? 'rgba(0,0,0,0.72)' : 'rgba(10,17,16,0.62)';
  const block = <Pressable style={StyleSheet.absoluteFill} onPress={() => {}} accessible={false} />;

  // Card goes below the control when it's in the top half, above it otherwise.
  const below = r ? r.y + r.h / 2 < H / 2 : true;
  const cardStyle = r ? (below ? { top: Math.min(r.y + r.h + 12, H - 260) } : { bottom: Math.max(H - r.y + 12, 16) }) : { top: H / 3 };
  const done = step.key === 'count' ? Math.max(0, Math.min(step.taps, total - startTotal.current)) : 0;

  return (
    <View ref={box} style={StyleSheet.absoluteFill} pointerEvents="box-none" collapsable={false}>
      {r ? (
        <>
          <View style={[styles.dim, { backgroundColor: dim, left: 0, right: 0, top: 0, height: Math.max(0, r.y) }]}>{block}</View>
          <View style={[styles.dim, { backgroundColor: dim, left: 0, right: 0, top: r.y + r.h, bottom: 0 }]}>{block}</View>
          <View style={[styles.dim, { backgroundColor: dim, left: 0, width: Math.max(0, r.x), top: r.y, height: r.h }]}>{block}</View>
          <View style={[styles.dim, { backgroundColor: dim, left: r.x + r.w, right: 0, top: r.y, height: r.h }]}>{block}</View>
          <View pointerEvents="none" style={[styles.ring, { left: r.x, top: r.y, width: r.w, height: r.h, borderColor: theme.brass }]} />
          {/* Look-only steps: the control itself can't be pressed during the tour. */}
          {!step.interactive ? <View style={{ position: 'absolute', left: r.x, top: r.y, width: r.w, height: r.h }}>{block}</View> : null}
        </>
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: dim }]}>{block}</View>
      )}

      {r ? (
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.brass, left: 16, right: 16 }, cardStyle]}>
          <Text style={[styles.step, { color: theme.muted }]}>{t('guide.step', { n: i + 1, of: steps.length })}</Text>
          <Text style={[styles.title, { color: theme.fg }]}>{t(`tour.${step.key}.title`)}</Text>
          <Text style={[styles.body, { color: theme.fg }]}>{t(`tour.${step.key}.body`)}</Text>
          {step.key === 'count' ? (
            <View style={styles.taps}>
              {Array.from({ length: step.taps }, (_, n) => (
                <View key={n} style={[styles.tap, { backgroundColor: n < done ? theme.brass : 'transparent', borderColor: theme.brass }]} />
              ))}
            </View>
          ) : null}
          <View style={styles.btns}>
            <Pressable onPress={onEnd} hitSlop={10} accessibilityRole="button">
              <Text style={[styles.skip, { color: theme.muted }]}>{t('guide.skip')}</Text>
            </Pressable>
            <Pressable onPress={next} accessibilityRole="button" style={({ pressed }) => [styles.next, { backgroundColor: theme.brass }, pressed && { opacity: 0.7 }]}>
              <Text style={[styles.nextT, { color: theme.bg }]}>{last ? t('guide.done') : t('guide.next')}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  dim: { position: 'absolute' },
  ring: { position: 'absolute', borderWidth: 2, borderRadius: 18 },
  card: { position: 'absolute', borderRadius: 18, borderWidth: 1, padding: 16, gap: 6, maxWidth: 420, alignSelf: 'center' },
  step: { fontFamily: FONTS.ui, fontSize: 12.5, letterSpacing: 0.6 },
  title: { fontFamily: FONTS.uiBold, fontSize: 18 },
  body: { fontFamily: FONTS.ui, fontSize: 15.5, lineHeight: 22 },
  taps: { flexDirection: 'row', gap: 8, marginTop: 4 },
  tap: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5 },
  btns: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  skip: { fontFamily: FONTS.ui, fontSize: 15 },
  next: { borderRadius: 999, paddingVertical: 10, paddingHorizontal: 20 },
  nextT: { fontFamily: FONTS.uiBold, fontSize: 15.5 },
});

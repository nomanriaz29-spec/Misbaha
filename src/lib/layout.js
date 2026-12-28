// Tablet and iPad layout. The app is designed as a phone column; on a wide screen the content
// stays a readable column in the middle instead of stretching edge to edge.
import { useWindowDimensions } from 'react-native';

export const MAX_W = 720; // widest a column of content gets
// Every orientation, so a Modal never forces the screen to rotate (iPad, and Android 16+ tablets,
// which ignore the portrait lock).
export const ORIENTATIONS = ['portrait', 'portrait-upside-down', 'landscape', 'landscape-left', 'landscape-right'];

export function isTabletSize(width, height) {
  return Math.min(width, height) >= 600;
}

// Horizontal padding that keeps content at most MAX_W wide; `base` on phones.
export function sidePad(width, base = 16, max = MAX_W) {
  return Math.max(base, Math.round((width - max) / 2));
}

export function useLayout(base = 16, max = MAX_W) {
  const { width, height } = useWindowDimensions();
  return { width, height, tablet: isTabletSize(width, height), side: sidePad(width, base, max) };
}

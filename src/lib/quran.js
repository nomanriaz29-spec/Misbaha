import AsyncStorage from '@react-native-async-storage/async-storage';

// Quran text is large, so each file is only loaded the first time it's needed.
let AR = null, META = null;
const TR_CACHE = {};
// Each translation is a separate file, loaded the first time it's opened.
const TR_FILES = {
  en: () => require('../data/quran/en.json'),
  ur: () => require('../data/quran/ur.json'),
  id: () => require('../data/quran/id.json'),
  tr: () => require('../data/quran/tr.json'),
  bn: () => require('../data/quran/bn.json'),
  fr: () => require('../data/quran/fr.json'),
};
export const meta = () => (META || (META = require('../data/quran/meta.json')));
export const arabic = (s) => (AR || (AR = require('../data/quran/ar.json')))[s - 1];
export function translation(s, lang) {
  if (!TR_FILES[lang]) return null;
  return (TR_CACHE[lang] || (TR_CACHE[lang] = TR_FILES[lang]()))[s - 1];
}

// meta row: [arabicName, name, englishMeaning, 'M'|'D', verses, juz, page]
export const surahInfo = (s) => {
  const m = meta()[s - 1];
  return { n: s, ar: m[0], name: m[1], meaning: m[2], place: m[3], verses: m[4], juz: m[5], page: m[6] };
};

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
export const arabicNumber = (n) => String(n).replace(/\d/g, (d) => AR_DIGITS[d]);
export const BISMILLAH = 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ';
export const hasBismillahHeader = (s) => s !== 1 && s !== 9;

const KEY = 'ratb.quran';
export const TR_OPTIONS = ['off', 'en', 'ur', 'id', 'tr', 'bn', 'fr', 'both'];
// Which translation to show under each verse. Older saves only had showTr (on/off, following the app language).
export function pickTr(saved, appLang) {
  if (TR_OPTIONS.includes(saved.tr)) return saved.tr;
  if (saved.showTr === false) return 'off';
  return appLang === 'ar' ? 'off' : TR_FILES[appLang] ? appLang : 'en';
}
const DEFAULT = { last: null, marks: [], tr: null, size: 1 };
const validRef = (r) => r && Number.isInteger(r.s) && r.s >= 1 && r.s <= 114 && Number.isInteger(r.a) && r.a >= 1 && r.a <= 286;

export async function loadQuranState(appLang = 'en') {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const s = raw ? JSON.parse(raw) : {};
    return {
      last: validRef(s.last) ? { s: s.last.s, a: s.last.a } : null,
      marks: Array.isArray(s.marks) ? s.marks.filter(validRef).slice(0, 200).map((m) => ({ s: m.s, a: m.a })) : [],
      tr: pickTr(s, appLang),
      size: [0.85, 1, 1.2, 1.4].includes(s.size) ? s.size : 1,
    };
  } catch (e) {
    return { ...DEFAULT, tr: pickTr({}, appLang) };
  }
}
export async function saveQuranState(state) {
  try { await AsyncStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
}

import { en, Dict } from './en';
import { es } from './es';
import { fr } from './fr';
import { de } from './de';
import { pt } from './pt';
import { it } from './it';

export type { Dict };
export type Lang = 'es' | 'en' | 'fr' | 'de' | 'pt' | 'it';

export const DICTS: Record<Lang, Dict> = { es, en, fr, de, pt, it };
export const LANGS: Lang[] = ['es', 'en', 'fr', 'de', 'pt', 'it'];

const STORE_KEY = 'conductores.lang';

/** Idioma del dispositivo/navegador si está soportado; si no, inglés. */
export function detectLang(): Lang {
  try {
    const saved = (globalThis as any).localStorage?.getItem(STORE_KEY);
    if (saved && saved in DICTS) return saved as Lang;
  } catch {}
  // navigator.language sigue el idioma del sistema en Electron y en navegadores;
  // en Android/iOS (Hermes) se usa Intl.
  const nav = (globalThis as any).navigator;
  let loc: string = (nav?.languages?.[0] || nav?.language || '') as string;
  if (!loc) {
    try {
      loc = Intl.DateTimeFormat().resolvedOptions().locale || '';
    } catch {}
  }
  const code = loc.slice(0, 2).toLowerCase();
  return (code in DICTS ? code : 'en') as Lang;
}

export function saveLang(l: Lang) {
  try {
    (globalThis as any).localStorage?.setItem(STORE_KEY, l);
  } catch {}
}

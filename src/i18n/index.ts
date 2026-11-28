import type { Locale } from '../types/trading';
import type { TranslationDictionary } from './types';
import { ru } from './ru';
import { en } from './en';

export const TRANSLATIONS: Record<Locale, TranslationDictionary> = { ru, en };

export function getDictionary(locale: Locale): TranslationDictionary {
  return TRANSLATIONS[locale] ?? ru;
}

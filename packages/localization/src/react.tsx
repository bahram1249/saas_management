'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';
import {
  dictionaries,
  isLocale,
  translate,
  type Dictionary,
  type DictionaryKey,
  type Locale,
} from './index';

interface I18nValue {
  locale: Locale;
  dictionary: Dictionary;
  dir: 'rtl' | 'ltr';
  t: (key: DictionaryKey | string, values?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  const value = useMemo<I18nValue>(() => {
    const safeLocale = isLocale(locale) ? locale : 'fa';
    const dictionary = dictionaries[safeLocale];
    return {
      locale: safeLocale,
      dictionary,
      dir: safeLocale === 'fa' ? 'rtl' : 'ltr',
      t: (key, values) => translate(dictionary, key, values),
    };
  }, [locale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const context = useContext(I18nContext);
  if (!context) throw new Error('useI18n must be used inside I18nProvider');
  return context;
}

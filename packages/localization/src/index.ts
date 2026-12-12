import { en } from './dictionaries/en';
import { fa, type Dictionary, type DictionaryKey } from './dictionaries/fa';

export type { Dictionary, DictionaryKey } from './dictionaries/fa';

export type Locale = 'fa' | 'en';
export const locales: Locale[] = ['fa', 'en'];
export const defaultLocale: Locale = 'fa';

export const dictionaries: Record<Locale, Dictionary> = { fa, en };

export function isLocale(value: unknown): value is Locale {
  return value === 'fa' || value === 'en';
}

export function getDictionary(locale: string | undefined | null): Dictionary {
  return isLocale(locale) ? dictionaries[locale] : dictionaries[defaultLocale];
}

export function translate(
  dictionary: Dictionary,
  key: DictionaryKey | string,
  values?: Record<string, string | number>,
): string {
  const template = (dictionary as Record<string, string>)[key] ?? key;
  if (!values) return template;
  return template.replace(/\{(\w+)\}/g, (_match, name: string) =>
    values[name] !== undefined ? String(values[name]) : `{${name}}`,
  );
}

export function translateError(
  locale: Locale,
  code: string | undefined,
  fallback?: string,
): string {
  const dictionary = getDictionary(locale);
  const key = `errors.${code ?? 'INTERNAL_ERROR'}`;
  const message = (dictionary as Record<string, string>)[key];
  return message ?? fallback ?? dictionary['common.somethingWrong'];
}

export function dirForLocale(locale: Locale): 'rtl' | 'ltr' {
  return locale === 'fa' ? 'rtl' : 'ltr';
}

export function intlLocale(locale: Locale): string {
  return locale === 'fa' ? 'fa-IR' : 'en-US';
}

export function formatNumber(
  value: number | bigint,
  locale: Locale,
  options?: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat(intlLocale(locale), options).format(value);
}

export function formatDate(
  value: string | Date,
  locale: Locale,
  options?: Intl.DateTimeFormatOptions,
): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '—';
  const defaultOptions: Intl.DateTimeFormatOptions = {
    dateStyle: 'medium',
    timeZone: 'UTC',
    ...options,
  };
  if (locale === 'fa') {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', defaultOptions).format(date);
  }
  return new Intl.DateTimeFormat('en-US', { ...defaultOptions, calendar: 'gregory' }).format(date);
}

export function formatDateTime(value: string | Date, locale: Locale): string {
  return formatDate(value, locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: locale === 'fa' ? 'Asia/Tehran' : 'UTC',
  });
}

export function formatRelativeTime(value: string | Date, locale: Locale): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000);
  const formatter = new Intl.RelativeTimeFormat(intlLocale(locale), { numeric: 'auto' });
  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ['year', 60 * 60 * 24 * 365],
    ['month', 60 * 60 * 24 * 30],
    ['day', 60 * 60 * 24],
    ['hour', 60 * 60],
    ['minute', 60],
    ['second', 1],
  ];
  for (const [unit, seconds] of units) {
    if (Math.abs(diffSeconds) >= seconds || unit === 'second') {
      return formatter.format(Math.round(diffSeconds / seconds), unit);
    }
  }
  return '';
}

export function formatMoneyIrr(amountIrr: bigint | number | string, locale: Locale): string {
  const value = typeof amountIrr === 'bigint' ? amountIrr : BigInt(Math.trunc(Number(amountIrr)));
  const toman = value / 10n;
  const formatted = formatNumber(toman, locale);
  return locale === 'fa' ? `${formatted} تومان` : `${formatted} Toman`;
}

export function formatBytes(bytes: number | bigint, locale: Locale): string {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value <= 0) return formatNumber(0, locale);
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exponent = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  const amount = value / 1024 ** exponent;
  return `${formatNumber(amount, locale, { maximumFractionDigits: exponent === 0 ? 0 : 1 })} ${units[exponent]}`;
}

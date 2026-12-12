import { cookies } from 'next/headers';
import { isLocale, type Locale } from '@abarhost/localization';
import {
  LOCALE_COOKIE,
  THEME_COOKIE,
  WORKSPACE_COOKIE,
  type ThemePreference,
} from './cookie-names';

export async function getLocale(): Promise<Locale> {
  const store = await cookies();
  const value = store.get(LOCALE_COOKIE)?.value;
  return isLocale(value) ? value : 'fa';
}

export async function getThemePreference(): Promise<ThemePreference> {
  const store = await cookies();
  const value = store.get(THEME_COOKIE)?.value;
  return value === 'light' || value === 'dark' || value === 'system' ? value : 'system';
}

export async function getWorkspaceCookie(): Promise<string | null> {
  const store = await cookies();
  return store.get(WORKSPACE_COOKIE)?.value ?? null;
}

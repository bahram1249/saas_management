import { isApiError } from '@abarhost/api-client';
import { translateError, type Locale } from '@abarhost/localization';

export function errorText(locale: Locale, error: unknown): string {
  if (isApiError(error)) return translateError(locale, error.code, error.message);
  return translateError(locale, 'INTERNAL_ERROR');
}

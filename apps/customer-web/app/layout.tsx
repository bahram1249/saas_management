import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/vazirmatn';
import '@fontsource-variable/inter';
import './globals.css';
import { I18nProvider } from '@abarhost/localization/react';
import { Toaster } from '@abarhost/ui';
import { dirForLocale } from '@abarhost/localization';
import { getLocale, getThemePreference } from '@/lib/cookies';

export const metadata: Metadata = {
  title: {
    default: 'ابرهاست | AbarHost',
    template: '%s | ابرهاست',
  },
  description: 'پلتفرم میزبانی ابری چندمستاجری برای استقرار برنامه‌ها و سرویس‌ها',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fbfaf7' },
    { media: '(prefers-color-scheme: dark)', color: '#0e1016' },
  ],
};

const themeScript = `(function(){try{var stored=localStorage.getItem('abarhost-theme');var pref=stored==='light'||stored==='dark'||stored==='system'?stored:'system';var dark=pref==='dark'||(pref==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=dark?'dark':'light';}catch(e){}})();`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const theme = await getThemePreference();
  const serverTheme = theme === 'light' || theme === 'dark' ? theme : 'light';

  return (
    <html
      lang={locale}
      dir={dirForLocale(locale)}
      data-theme={serverTheme}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <I18nProvider locale={locale}>
          {children}
          <Toaster />
        </I18nProvider>
      </body>
    </html>
  );
}

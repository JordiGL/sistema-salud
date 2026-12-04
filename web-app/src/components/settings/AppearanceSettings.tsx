'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@/components/theme-provider';
import { LOCALES } from '@/config/locales';
import { useSwitchLocale } from '@/components/locale-provider';
import { BACKGROUNDS } from '@/config/background';

const optionClass = (active: boolean) =>
  `inline-flex items-center gap-2 px-4 h-9 rounded-full text-sm font-bold transition-all ${
    active
      ? 'bg-primary text-primary-foreground shadow-sm'
      : 'text-muted-foreground bg-muted/30 hover:bg-hover hover:text-foreground'
  }`;

/** Idioma, tema (los dos están también en la barra lateral) y fondo. */
export function AppearanceSettings() {
  const t = useTranslations('Settings');
  const locale = useLocale();
  const { theme, setTheme, background, setBackground } = useTheme();
  const switchLocale = useSwitchLocale();

  return (
    <section className="bg-card border border-border rounded-2xl shadow-sm divide-y divide-border">
      <div className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-semibold">{t('language')}</h3>
          <p className="text-sm text-muted-foreground">{t('languageHint')}</p>
        </div>
        <div className="flex items-center gap-1 bg-background p-1 rounded-full border border-border">
          {LOCALES.map((code) => (
            <button key={code} type="button" onClick={() => switchLocale(code)} aria-pressed={locale === code} className={optionClass(locale === code)}>
              {t(`languages.${code}`)}
            </button>
          ))}
        </div>
      </div>

      <div className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-semibold">{t('theme')}</h3>
          <p className="text-sm text-muted-foreground">{t('themeHint')}</p>
        </div>
        <div className="flex items-center gap-1 bg-background p-1 rounded-full border border-border">
          <button type="button" aria-pressed={theme === 'light'} onClick={() => setTheme('light')} className={optionClass(theme === 'light')}>
            <Sun size={16} /> {t('themes.light')}
          </button>
          <button type="button" aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')} className={optionClass(theme === 'dark')}>
            <Moon size={16} /> {t('themes.dark')}
          </button>
        </div>
      </div>

      <div className="p-5 space-y-4">
        <div>
          <h3 className="font-semibold">{t('background')}</h3>
          <p className="text-sm text-muted-foreground">{t('backgroundHint')}</p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {BACKGROUNDS.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={background === name}
              onClick={() => setBackground(name)}
              className="group flex flex-col gap-2 rounded-xl text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                data-background={name}
                className={`backdrop-preview block h-20 w-full rounded-xl border-2 transition-colors ${
                  background === name ? 'border-primary' : 'border-border group-hover:border-input'
                }`}
              />
              <span className={background === name ? 'text-foreground' : 'text-muted-foreground'}>
                {t(`backgrounds.${name}`)}
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

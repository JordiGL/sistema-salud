'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Check, Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '@/components/theme-provider';
import { LOCALES } from '@/config/locales';
import { useSwitchLocale } from '@/components/locale-provider';
import { BACKGROUNDS } from '@/config/background';
import { ACCENTS } from '@/config/accent';
import { TONES } from '@/config/tone';

const optionClass = (active: boolean) =>
  `inline-flex items-center gap-2 px-4 h-9 rounded-full text-sm font-bold transition-all ${
    active
      ? 'bg-primary text-primary-foreground shadow-sm'
      : 'text-muted-foreground bg-muted/30 hover:bg-hover hover:text-foreground'
  }`;

const THEME_OPTIONS = [
  { value: 'system', Icon: Monitor },
  { value: 'light', Icon: Sun },
  { value: 'dark', Icon: Moon },
] as const;

/** Idioma, tema (los dos están también en la barra lateral), tono, color y fondo. */
export function AppearanceSettings() {
  const t = useTranslations('Settings');
  const locale = useLocale();
  const { preference, setTheme, background, setBackground, accent, setAccent, tone, setTone } = useTheme();
  const switchLocale = useSwitchLocale();

  return (
    <section className="divide-y divide-border">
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
        <div className="grid w-full grid-cols-3 gap-1 bg-background p-1 rounded-full border border-border sm:flex sm:w-auto">
          {THEME_OPTIONS.map(({ value, Icon }) => (
            <button key={value} type="button" aria-pressed={preference === value} onClick={() => setTheme(value)} className={`${optionClass(preference === value)} justify-center max-sm:px-1 max-sm:[&>svg]:hidden`}>
              <Icon size={16} /> {t(`themes.${value}`)}
            </button>
          ))}
        </div>
      </div>

      <div className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-semibold">{t('tone')}</h3>
          <p className="text-sm text-muted-foreground">{t('toneHint')}</p>
        </div>
        <div className="grid w-full grid-cols-3 gap-1 bg-background p-1 rounded-full border border-border sm:flex sm:w-auto">
          {TONES.map((name) => (
            <button key={name} type="button" aria-pressed={tone === name} onClick={() => setTone(name)} className={`${optionClass(tone === name)} justify-center max-sm:px-1`}>
              {t(`tones.${name}`)}
            </button>
          ))}
        </div>
      </div>

      <div className="p-5 space-y-4">
        <div>
          <h3 className="font-semibold">{t('accent')}</h3>
          <p className="text-sm text-muted-foreground">{t('accentHint')}</p>
        </div>
        <div className="grid grid-cols-4 gap-3 sm:grid-cols-8">
          {ACCENTS.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={accent === name}
              onClick={() => setAccent(name)}
              className="group flex flex-col items-center gap-2 rounded-xl py-1 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                className={`rounded-full border-2 p-0.5 transition-colors ${
                  accent === name ? 'border-foreground' : 'border-transparent group-hover:border-input'
                }`}
              >
                <span data-accent={name} aria-hidden className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  {accent === name && <Check size={18} />}
                </span>
              </span>
              <span className={accent === name ? 'text-foreground' : 'text-muted-foreground'}>{t(`accents.${name}`)}</span>
            </button>
          ))}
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

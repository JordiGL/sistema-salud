'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Check, Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '@/components/theme-provider';
import { LOCALES, type Locale } from '@/config/locales';
import { useSwitchLocale } from '@/components/locale-provider';
import { BACKGROUNDS } from '@/config/background';
import { ACCENTS } from '@/config/accent';
import { TONES } from '@/config/tone';
import { Segmented } from '@/components/ui/segmented';

// Los tres selectores de una opción, con el mismo aspecto.
const SELECTOR = {
  variant: 'primary',
  className: 'bg-background',
  optionClassName: 'h-9 gap-2 px-4 text-sm font-bold rounded-sm',
  indicatorClassName: 'rounded-sm',
} as const;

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
        <Segmented
          {...SELECTOR}
          label={t('language')}
          value={locale}
          onChange={(code) => switchLocale(code as Locale)}
          options={LOCALES.map((code) => ({ value: code, label: t(`languages.${code}`) }))}
        />
      </div>

      <div className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-semibold">{t('theme')}</h3>
          <p className="text-sm text-muted-foreground">{t('themeHint')}</p>
        </div>
        <Segmented
          {...SELECTOR}
          label={t('theme')}
          value={preference}
          onChange={setTheme}
          className="w-full bg-background sm:w-auto"
          optionClassName={`${SELECTOR.optionClassName} max-sm:px-1 max-sm:[&>svg]:hidden`}
          options={THEME_OPTIONS.map(({ value, Icon }) => ({ value, label: <><Icon size={16} /> {t(`themes.${value}`)}</> }))}
        />
      </div>

      <div className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-semibold">{t('tone')}</h3>
          <p className="text-sm text-muted-foreground">{t('toneHint')}</p>
        </div>
        <Segmented
          {...SELECTOR}
          label={t('tone')}
          value={tone}
          onChange={setTone}
          className="w-full bg-background sm:w-auto"
          optionClassName={`${SELECTOR.optionClassName} max-sm:px-1`}
          options={TONES.map((name) => ({ value: name, label: t(`tones.${name}`) }))}
        />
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
                className={`rounded-lg border-2 p-0.5 transition-colors ${
                  accent === name ? 'border-foreground' : 'border-transparent group-hover:border-input'
                }`}
              >
                <span data-accent={name} aria-hidden className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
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

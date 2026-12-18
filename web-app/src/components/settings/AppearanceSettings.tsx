'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Check, Contrast, Image as ImageIcon, Languages, Monitor, Moon, Palette, Sun, SunMoon } from 'lucide-react';
import { useTheme } from '@/components/theme-provider';
import { LOCALES, type Locale } from '@/config/locales';
import { useSwitchLocale } from '@/components/locale-provider';
import { BACKGROUNDS } from '@/config/background';
import { ACCENTS } from '@/config/accent';
import { TONES } from '@/config/tone';
import { Segmented } from '@/components/ui/segmented';
import { SettingsCard, SettingsColumn, SettingsGrid } from './settings-card';

// Los tres selectores de una opción, con el mismo aspecto: al lado del título, con el ancho justo.
// En el móvil bajan debajo y lo ocupan todo, para tocarlos bien.
const SELECTOR = {
  variant: 'primary',
  className: 'w-full bg-background sm:w-auto',
  optionClassName: 'h-9 flex-1 gap-2 px-2 sm:flex-none sm:px-3 text-sm font-bold rounded-sm',
  indicatorClassName: 'rounded-sm',
} as const;

// El del tema es de iconos: un poco más grande que los de texto.
const THEME_SELECTOR = { ...SELECTOR, optionClassName: 'h-10 flex-1 gap-2 px-3 sm:flex-none sm:px-4 text-sm font-bold rounded-sm' } as const;

const THEME_OPTIONS = [
  { value: 'light', Icon: Sun },
  { value: 'dark', Icon: Moon },
  { value: 'system', Icon: Monitor },
] as const;

/** Idioma, tema (los dos están también en la barra lateral), tono, color y fondo. */
export function AppearanceSettings() {
  const t = useTranslations('Settings');
  const locale = useLocale();
  const { preference, setTheme, background, setBackground, accent, setAccent, tone, setTone } = useTheme();
  const switchLocale = useSwitchLocale();

  return (
    <SettingsGrid>
      <SettingsColumn>
      <SettingsCard icon={<Languages size={18} />} title={t('language')} description={t('languageHint')}
          compact
          action={
            <Segmented
              {...SELECTOR}
              label={t('language')}
              value={locale}
              onChange={(code) => switchLocale(code as Locale)}
              options={LOCALES.map((code) => ({ value: code, label: code.toUpperCase(), title: t(`languages.${code}`) }))}
            />
          }
        />

      <SettingsCard icon={<SunMoon size={18} />} title={t('theme')} description={t('themeHint')}
          compact
          action={
            <Segmented
              {...THEME_SELECTOR}
              label={t('theme')}
              value={preference}
              onChange={setTheme}
              options={THEME_OPTIONS.map(({ value, Icon }) => ({ value, label: <Icon size={18} />, title: t(`themes.${value}`) }))}
            />
          }
        />

      <SettingsCard icon={<Contrast size={18} />} title={t('tone')} description={t('toneHint')}
          compact
          action={
            <Segmented
              {...SELECTOR}
              label={t('tone')}
              value={tone}
              onChange={setTone}
              optionClassName={`${SELECTOR.optionClassName} max-sm:px-1`}
              options={TONES.map((name) => ({ value: name, label: t(`tones.${name}`) }))}
            />
          }
        />
      </SettingsColumn>

      <SettingsColumn>
      <SettingsCard icon={<Palette size={18} />} title={t('accent')} description={t('accentHint')}>
        <div className="grid grid-cols-4 gap-3">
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
      </SettingsCard>

      <SettingsCard icon={<ImageIcon size={18} />} title={t('background')} description={t('backgroundHint')}>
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
      </SettingsCard>
      </SettingsColumn>
    </SettingsGrid>
  );
}

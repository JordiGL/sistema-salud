'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Archive, ArchiveRestore, CalendarClock, MapPin, Plus, RotateCcw, Stethoscope } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useOptions } from '@/components/options-provider';
import { DEFAULT_EVENT_COLORS } from '@/lib/event-colors';
import { OFFERED_EVENT_TYPES } from '@/lib/options';
import { ApiError, optionsApi, type CustomOption, type OptionKind } from '@/lib/api';
import { CustomMeasuresSettings } from './CustomMeasuresSettings';
import { SettingsCard, SettingsColumn, SettingsGrid, SettingsRows } from './settings-card';

const MAX_NAME = 40;
const DEFAULT_COLOR = '#6366f1';
const DEFAULT_DARK_COLOR = '#818cf8';
const COLOR_INPUT = 'h-9 w-11 shrink-0 cursor-pointer rounded-lg border border-border bg-transparent p-0.5';
/** Nombre, color en claro, color en oscuro y un botón: las columnas de cada tipo de evento. */
const COLOR_ROW = 'grid grid-cols-[minmax(0,1fr)_2.75rem_2.75rem_2.25rem] items-center gap-2';
type EventType = (typeof OFFERED_EVENT_TYPES)[number];

/** Una lista (tipos de evento, contextos o lugares): las propias, y un formulario para añadir. */
function OptionList({ kind, icon }: { kind: OptionKind; icon: React.ReactNode }) {
  const t = useTranslations('OptionLists');
  const { custom, setCustom } = useOptions();
  const [name, setName] = useState('');
  const [color, setColor] = useState(DEFAULT_COLOR);
  const [darkColor, setDarkColor] = useState(DEFAULT_DARK_COLOR);
  const [busy, setBusy] = useState(false);
  const tType = useTranslations('HealthEvents.types');
  const newLabel = { event: t('event.new'), context: t('context.new'), location: t('location.new') }[kind];
  const own = custom[kind];
  const withColor = kind === 'event';

  const fail = (error: unknown) => {
    const code = error instanceof ApiError ? error.message : '';
    toast.error(['OPTION_LIMIT', 'OPTION_DUPLICATED', 'OPTION_NAME_REQUIRED'].includes(code) ? t(`errors.${code}`) : t('errors.generic'));
  };

  const replace = (option: CustomOption) =>
    setCustom({ ...custom, [kind]: custom[kind].map((o) => (o.id === option.id ? option : o)) });

  const add = async () => {
    setBusy(true);
    try {
      const created = await optionsApi.add(kind, { name: name.trim(), ...(withColor ? { color, darkColor } : {}) });
      setCustom({ ...custom, [kind]: [...custom[kind], created] });
      setName('');
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  };

  const change = async (option: CustomOption, data: { name?: string; color?: string; darkColor?: string; archived?: boolean }) => {
    try {
      replace(await optionsApi.update(kind, option.id, data));
    } catch (error) {
      fail(error);
    }
  };

  // Los colores de un tipo de serie: se ven al momento y se guardan detrás.
  const colorsOf = (type: EventType) => custom.eventColors[type] ?? DEFAULT_EVENT_COLORS[type];
  const saveBuiltIn = async (type: EventType, next: { light: string; dark: string } | null) => {
    const { [type]: _old, ...rest } = custom.eventColors;
    void _old;
    setCustom({ ...custom, eventColors: next ? { ...rest, [type]: next } : rest });
    try {
      if (next) await optionsApi.setEventColors(type, next);
      else await optionsApi.resetEventColors(type);
    } catch (error) {
      fail(error);
      setCustom(await optionsApi.get());
    }
  };

  return (
    <SettingsCard icon={icon} title={t(`${kind}.title`)} description={t(`${kind}.description`)}>
      {(own.length > 0 || withColor) && (
        <SettingsRows>
          {withColor && (
            <div className={`${COLOR_ROW} px-2 py-2 text-xs font-bold text-muted-foreground`}>
              <span className="pl-1">{t('type')}</span>
              <span className="text-center">{t('light')}</span>
              <span className="text-center">{t('dark')}</span>
              <span />
            </div>
          )}
          {withColor && OFFERED_EVENT_TYPES.map((type) => {
            const colors = colorsOf(type);
            const name = tType(type);
            return (
              <div key={type} className={`${COLOR_ROW} p-2`}>
                <span className="min-w-0 pl-1 text-sm">{name}</span>
                <input type="color" aria-label={t('color', { name })} value={colors.light} onChange={(e) => void saveBuiltIn(type, { ...colors, light: e.target.value })} className={COLOR_INPUT} />
                <input type="color" aria-label={t('darkColor', { name })} value={colors.dark} onChange={(e) => void saveBuiltIn(type, { ...colors, dark: e.target.value })} className={COLOR_INPUT} />
                {custom.eventColors[type] ? (
                  <Button type="button" variant="ghost" size="icon" className="h-9 w-9" onClick={() => void saveBuiltIn(type, null)} aria-label={t('resetColor', { name })} title={t('resetColor', { name })}>
                    <RotateCcw size={16} />
                  </Button>
                ) : <span />}
              </div>
            );
          })}
          {own.map((option) => (
            <div key={option.id} className={`${withColor ? COLOR_ROW : 'flex items-center gap-2'} p-2 ${option.archived ? 'opacity-60' : ''}`}>
              <Input
                aria-label={t('name', { name: option.name })}
                defaultValue={option.name}
                maxLength={MAX_NAME}
                onBlur={(e) => {
                  const next = e.target.value.trim();
                  if (next && next !== option.name) void change(option, { name: next });
                  else e.target.value = option.name;
                }}
                className="h-9 min-w-0 flex-1"
              />
              {withColor && (
                <>
                  <input type="color" aria-label={t('color', { name: option.name })} value={option.color ?? DEFAULT_COLOR} onChange={(e) => void change(option, { color: e.target.value })} className={COLOR_INPUT} />
                  <input type="color" aria-label={t('darkColor', { name: option.name })} value={option.darkColor ?? option.color ?? DEFAULT_COLOR} onChange={(e) => void change(option, { darkColor: e.target.value })} className={COLOR_INPUT} />
                </>
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void change(option, { archived: !option.archived })}
                aria-label={t(option.archived ? 'restore' : 'archive', { name: option.name })}
                title={t(option.archived ? 'restore' : 'archive', { name: option.name })}
              >
                {option.archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
              </Button>
            </div>
          ))}
        </SettingsRows>
      )}
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) void add();
        }}
      >
        <div className={withColor ? 'grid grid-cols-[minmax(0,1fr)_2.75rem_2.75rem] items-center gap-2 px-2' : 'flex items-center gap-2'}>
          <Input aria-label={newLabel} placeholder={newLabel} value={name} maxLength={MAX_NAME} onChange={(e) => setName(e.target.value)} className="min-w-0 flex-1" />
          {withColor ? (
            <>
              <input type="color" aria-label={t('newColor')} value={color} onChange={(e) => setColor(e.target.value)} className={COLOR_INPUT} />
              <input type="color" aria-label={t('newDarkColor')} value={darkColor} onChange={(e) => setDarkColor(e.target.value)} className={COLOR_INPUT} />
            </>
          ) : (
            <Button type="submit" disabled={busy || !name.trim()}>
              <Plus size={16} /> {t('add')}
            </Button>
          )}
        </div>
        {withColor && (
          <div className="flex justify-end">
            <Button type="submit" disabled={busy || !name.trim()}>
              <Plus size={16} /> {t('add')}
            </Button>
          </div>
        )}
      </form>
    </SettingsCard>
  );
}

/** Pestaña «Listas»: tipos de evento, contextos y lugares propios del perfil (MEJORAS-25). */
export function OptionListsSettings() {
  const t = useTranslations('OptionLists');
  return (
    <div>
      {/* El mismo margen que los bloques de debajo. */}
      <p className="px-4 pt-4 text-sm text-muted-foreground sm:px-5 sm:pt-5">{t('intro')}</p>
      <SettingsGrid>
      <SettingsColumn>
        <OptionList kind="event" icon={<CalendarClock size={18} />} />
        <CustomMeasuresSettings />
      </SettingsColumn>
      <SettingsColumn>
        <OptionList kind="context" icon={<Stethoscope size={18} />} />
        <OptionList kind="location" icon={<MapPin size={18} />} />
      </SettingsColumn>
      </SettingsGrid>
    </div>
  );
}

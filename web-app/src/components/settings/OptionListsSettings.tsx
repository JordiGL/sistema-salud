'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Archive, ArchiveRestore, CalendarClock, MapPin, Plus, Stethoscope } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useOptions } from '@/components/options-provider';
import { ApiError, optionsApi, type CustomOption, type OptionKind } from '@/lib/api';
import { CustomMeasuresSettings } from './CustomMeasuresSettings';
import { SettingsCard, SettingsColumn, SettingsGrid, SettingsRows } from './settings-card';

const MAX_NAME = 40;
const DEFAULT_COLOR = '#6366f1';

/** Una lista (tipos de evento, contextos o lugares): las propias, y un formulario para añadir. */
function OptionList({ kind, icon }: { kind: OptionKind; icon: React.ReactNode }) {
  const t = useTranslations('OptionLists');
  const { custom, setCustom } = useOptions();
  const [name, setName] = useState('');
  const [color, setColor] = useState(DEFAULT_COLOR);
  const [busy, setBusy] = useState(false);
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
      const created = await optionsApi.add(kind, { name: name.trim(), ...(withColor ? { color } : {}) });
      setCustom({ ...custom, [kind]: [...custom[kind], created] });
      setName('');
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  };

  const change = async (option: CustomOption, data: { name?: string; color?: string; archived?: boolean }) => {
    try {
      replace(await optionsApi.update(kind, option.id, data));
    } catch (error) {
      fail(error);
    }
  };

  return (
    <SettingsCard icon={icon} title={t(`${kind}.title`)} description={t(`${kind}.description`)}>
      {own.length > 0 && (
        <SettingsRows>
          {own.map((option) => (
            <div key={option.id} className={`flex items-center gap-2 p-2 ${option.archived ? 'opacity-60' : ''}`}>
              {withColor && (
                <input
                  type="color"
                  aria-label={t('color', { name: option.name })}
                  value={option.color ?? DEFAULT_COLOR}
                  onChange={(e) => void change(option, { color: e.target.value })}
                  className="h-8 w-8 shrink-0 cursor-pointer rounded border border-border bg-transparent p-0.5"
                />
              )}
              <Input
                aria-label={t('name', { name: option.name })}
                defaultValue={option.name}
                maxLength={MAX_NAME}
                onBlur={(e) => {
                  const next = e.target.value.trim();
                  if (next && next !== option.name) void change(option, { name: next });
                  else e.target.value = option.name;
                }}
                className="h-8 min-w-0 flex-1"
              />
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
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) void add();
        }}
      >
        {withColor && (
          <input
            type="color"
            aria-label={t('newColor')}
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="h-9 w-9 shrink-0 cursor-pointer rounded border border-border bg-transparent p-0.5"
          />
        )}
        <Input
          aria-label={newLabel}
          placeholder={newLabel}
          value={name}
          maxLength={MAX_NAME}
          onChange={(e) => setName(e.target.value)}
          className="min-w-0 flex-1"
        />
        <Button type="submit" disabled={busy || !name.trim()}>
          <Plus size={16} /> {t('add')}
        </Button>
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

'use client';

import { DELETE_BUTTON } from '@/components/ui/row-actions';
import { useLocale, useTranslations } from 'next-intl';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import type { Device, Peripheral } from '@/lib/api';
import { ago } from './last-seen';
import { isSame, PERIPHERAL_ICONS } from './peripherals';

/** Los aparatos de una base, cada uno con su pausa de avisos. */
export function PeripheralList({ device, canEdit, busy, onPause, onRemove, onAdd }: {
  device: Device;
  canEdit: boolean;
  busy: boolean;
  onPause: (peripheral: Peripheral, paused: boolean) => void;
  onRemove: (peripheral: Peripheral) => void;
  onAdd: () => void;
}) {
  const t = useTranslations('Devices');
  const locale = useLocale();

  const detail = (peripheral: Peripheral) => {
    const seen = device.nearby?.devices.some((s) => isSame(peripheral, s));
    const type = peripheral.type ? t(`peripherals.types.${peripheral.type}`) : t('peripherals.unknownType');
    const state = seen ? t('peripherals.seen', { when: ago(device.nearby!.at, locale) }) : t('peripherals.unseen');
    const { battery } = peripheral;
    return [type, state, battery != null && t('battery', { percent: battery })].filter(Boolean).join(' · ');
  };

  const row = (peripheral: Peripheral) => {
    const { name } = peripheral;
    const Icon = PERIPHERAL_ICONS[peripheral.type ?? 'unknown'];
    return (
      <li key={peripheral.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
        <Icon size={18} aria-hidden className="shrink-0 text-primary" />
        <div className="min-w-32 flex-1">
          <p className="truncate text-sm font-medium">{name}</p>
          <p className="text-xs text-muted-foreground">{detail(peripheral)}</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <label className="flex items-center gap-2 text-sm">
            {t('pause')}
            <Switch
              aria-label={`${t('pause')}: ${name}`}
              checked={peripheral.paused}
              disabled={!canEdit || busy}
              onCheckedChange={(paused) => onPause(peripheral, paused)}
            />
          </label>
          {canEdit && (
            <Button variant="ghost" size="icon" aria-label={t('peripherals.remove', { name })} title={t('peripherals.remove', { name })} onClick={() => onRemove(peripheral)} className={DELETE_BUTTON}>
              <Trash2 size={16} />
            </Button>
          )}
        </div>
      </li>
    );
  };

  return (
    <div className="border-t border-border">
      <ul aria-label={t('peripherals.listLabel', { name: device.name })} className="divide-y divide-border">
        {device.peripherals.map(row)}
      </ul>
      {device.peripherals.length === 0 && <p className="px-4 py-3 text-sm text-muted-foreground">{t('peripherals.empty')}</p>}
      {canEdit && (
        <div className="flex justify-end border-t border-border px-4 py-3">
          <Button variant="outline" onClick={onAdd} aria-haspopup="dialog" className="gap-2">
            <Plus size={16} /> {t('peripherals.add')}
          </Button>
        </div>
      )}
    </div>
  );
}

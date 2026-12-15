'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import type { Device, Peripheral } from '@/lib/api';
import { ago } from './last-seen';
import { bandIsAutomatic, isSame, PERIPHERAL_ICONS } from './peripherals';

/** Los aparatos de una base, cada uno con su pausa de avisos. */
export function PeripheralList({ device, canEdit, busy, onPause, onRemove, onAdd }: {
  device: Device;
  canEdit: boolean;
  busy: boolean;
  /** null: la banda automática. */
  onPause: (peripheral: Peripheral | null, paused: boolean) => void;
  onRemove: (peripheral: Peripheral) => void;
  onAdd: () => void;
}) {
  const t = useTranslations('Devices');
  const locale = useLocale();

  const detail = (peripheral: Peripheral) => {
    const seen = device.nearby?.devices.some((s) => isSame(peripheral, s));
    const type = peripheral.type ? t(`peripherals.types.${peripheral.type}`) : t('peripherals.unknownType');
    return `${type} · ${seen ? t('peripherals.seen', { when: ago(device.nearby!.at, locale) }) : t('peripherals.unseen')}`;
  };

  const row = (peripheral: Peripheral | null, name: string, description: string) => {
    const Icon = PERIPHERAL_ICONS[peripheral ? (peripheral.type ?? 'unknown') : 'heart'];
    return (
      <li key={peripheral?.id ?? 'auto'} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
        <Icon size={18} aria-hidden className="shrink-0 text-primary" />
        <div className="min-w-32 flex-1">
          <p className="truncate text-sm font-medium">{name}</p>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <label className="flex items-center gap-2 text-sm">
            {t('pause')}
            <Switch
              aria-label={`${t('pause')}: ${name}`}
              checked={peripheral ? peripheral.paused : device.paused}
              disabled={!canEdit || busy}
              onCheckedChange={(paused) => onPause(peripheral, paused)}
            />
          </label>
          {/* La banda automática no se quita: deja el hueco para que los interruptores queden en columna. */}
          {!peripheral && canEdit && <span aria-hidden className="size-9" />}
          {peripheral && canEdit && (
            <Button variant="ghost" size="icon" aria-label={t('peripherals.remove', { name })} title={t('peripherals.remove', { name })} onClick={() => onRemove(peripheral)}>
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
        {bandIsAutomatic(device) && row(null, t('peripherals.types.heart'), t('peripherals.auto'))}
        {device.peripherals.map((p) => row(p, p.name, detail(p)))}
      </ul>
      {canEdit && (
        <div className="border-t border-border px-4 py-3">
          <Button variant="outline" onClick={onAdd} aria-haspopup="dialog" className="w-full gap-2 sm:w-auto">
            <Plus size={16} /> {t('peripherals.add')}
          </Button>
        </div>
      )}
    </div>
  );
}

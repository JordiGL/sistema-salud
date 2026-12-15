'use client';

import { useSyncExternalStore } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Bluetooth, BluetoothSearching, Check, Keyboard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import type { Device, Peripheral } from '@/lib/api';
import { chooseHeartRateDevice, hasBluetooth } from '@/lib/bluetooth/device';
import { ago } from './last-seen';

const subscribe = () => () => {};

/** Ventana para elegir qué banda lee una base, entre las que ve. */
export function BandDialog({ device, onChoose, onName, onType, onClose }: {
  /** Base de la que se elige; null: cerrada. */
  device: Device | null;
  onChoose: (address: string | null) => void;
  /** La encontrada con este móvil, por su nombre. */
  onName: (name: string) => void;
  /** Se quiere escribir una que no está en la lista. */
  onType: () => void;
  onClose: () => void;
}) {
  const t = useTranslations('Devices');
  const locale = useLocale();
  const bluetooth = useSyncExternalStore(subscribe, hasBluetooth, () => false);
  const seen = device?.nearby?.devices ?? [];
  const chosen = device?.band ?? null;
  // La elegida sale aunque ahora no se vea.
  const bands: Peripheral[] = chosen && !seen.some((b) => b.address === chosen.address) ? [chosen, ...seen] : seen;

  // El navegador no da la dirección Bluetooth, solo el nombre: con él la encuentra la base.
  const search = async () => {
    try {
      const name = (await chooseHeartRateDevice()).name?.trim().slice(0, 60);
      if (name) onName(name);
      else toast.error(t('band.noName'));
    } catch (error) {
      // Cerrar la lista del navegador sin elegir no es un fallo.
      if (!(error instanceof DOMException && error.name === 'NotFoundError')) {
        console.error(error);
        toast.error(t('error'));
      }
    }
  };

  const option = (address: string | null, name: string, detail: string) => {
    const active = (chosen?.address ?? null) === address;
    return (
      <li key={address ?? 'auto'}>
        <button
          type="button"
          aria-current={active ? 'true' : undefined}
          // La escrita a mano ya es la elegida: no hay nada que cambiar.
          onClick={() => (address === '' ? onClose() : onChoose(address))}
          className={`flex min-h-16 w-full items-center gap-3 rounded-xl border px-4 py-3 text-left hover:bg-hover ${active ? 'border-primary bg-primary/10' : 'border-border'}`}
        >
          <span className="min-w-0 flex-1">
            <span className={`block truncate ${active ? 'font-semibold' : 'font-medium'}`}>{name}</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">{detail}</span>
          </span>
          {active && <Check size={18} className="shrink-0 text-primary" />}
        </button>
      </li>
    );
  };

  return (
    <ConfirmDialog
      open={device !== null}
      icon={<Bluetooth size={22} />}
      title={t('band.choose')}
      cancelLabel={t('close')}
      onCancel={onClose}
    >
      <p className="text-xs text-muted-foreground">{seen.length === 0 ? t('band.none') : t('band.hint')}</p>
      <ul className="space-y-3">
        {option(null, t('band.auto'), t('band.autoHint'))}
        {bands.map((band) =>
          option(
            band.address,
            band.name,
            band.address === ''
              ? t('band.typed')
              : `${seen.some((b) => b.address === band.address) ? t('band.seen', { when: ago(device!.nearby!.at, locale) }) : t('band.unseen')} · ${band.address}`,
          ),
        )}
        {bluetooth && (
          <li>
            <Button type="button" variant="outline" onClick={() => void search()} className="w-full gap-2">
              <BluetoothSearching size={16} /> {t('band.phone')}
            </Button>
          </li>
        )}
        <li>
          <Button type="button" variant="outline" onClick={onType} className="w-full gap-2">
            <Keyboard size={16} /> {t('band.type')}
          </Button>
        </li>
      </ul>
    </ConfirmDialog>
  );
}

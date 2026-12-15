'use client';

import { useSyncExternalStore } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { BluetoothSearching, Keyboard, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import type { Device } from '@/lib/api';
import { chooseHealthDevice, hasBluetooth } from '@/lib/bluetooth/device';
import { ago } from './last-seen';
import { isSame, PERIPHERAL_ICONS } from './peripherals';

const subscribe = () => () => {};

/** Ventana para añadir un aparato a una base, entre los que ve. */
export function AddPeripheralDialog({ device, onChoose, onName, onType, onClose }: {
  /** Base a la que se añade; null: cerrada. */
  device: Device | null;
  onChoose: (address: string) => void;
  /** El encontrado con este móvil, por su nombre. */
  onName: (name: string) => void;
  /** Se quiere escribir uno que no está en la lista. */
  onType: () => void;
  onClose: () => void;
}) {
  const t = useTranslations('Devices');
  const locale = useLocale();
  const bluetooth = useSyncExternalStore(subscribe, hasBluetooth, () => false);
  const seen = (device?.nearby?.devices ?? []).filter((s) => !device!.peripherals.some((p) => isSame(p, s)));

  // El navegador no da la dirección Bluetooth, solo el nombre: con él lo encuentra la base.
  const search = async () => {
    try {
      const name = (await chooseHealthDevice()).name?.trim().slice(0, 60);
      if (name) onName(name);
      else toast.error(t('peripherals.noName'));
    } catch (error) {
      // Cerrar la lista del navegador sin elegir no es un fallo.
      if (!(error instanceof DOMException && error.name === 'NotFoundError')) {
        console.error(error);
        toast.error(t('error'));
      }
    }
  };

  return (
    <ConfirmDialog
      open={device !== null}
      icon={<Plus size={22} />}
      title={t('peripherals.add')}
      cancelLabel={t('close')}
      onCancel={onClose}
    >
      <p className="text-xs text-muted-foreground">{seen.length === 0 ? t('peripherals.none') : t('peripherals.hint')}</p>
      <ul className="space-y-3">
        {seen.map((found) => {
          const Icon = PERIPHERAL_ICONS[found.type ?? 'heart'];
          return (
            <li key={found.address}>
              <button
                type="button"
                onClick={() => onChoose(found.address)}
                className="flex min-h-16 w-full items-center gap-3 rounded-xl border border-border px-4 py-3 text-left hover:bg-hover"
              >
                <Icon size={20} aria-hidden className="shrink-0 text-primary" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{found.name}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {t(`peripherals.types.${found.type ?? 'heart'}`)} · {t('peripherals.seen', { when: ago(device!.nearby!.at, locale) })} · {found.address}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
        {bluetooth && (
          <li>
            <Button type="button" variant="outline" onClick={() => void search()} className="w-full gap-2">
              <BluetoothSearching size={16} /> {t('peripherals.phone')}
            </Button>
          </li>
        )}
        <li>
          <Button type="button" variant="outline" onClick={onType} className="w-full gap-2">
            <Keyboard size={16} /> {t('peripherals.type')}
          </Button>
        </li>
      </ul>
    </ConfirmDialog>
  );
}

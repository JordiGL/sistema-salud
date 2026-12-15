'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Check } from 'lucide-react';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import type { Device, Peripheral } from '@/lib/api';
import { ago } from './last-seen';

/** Hoja desde abajo para elegir qué banda lee una base, entre las que ve. */
export function BandSheet({ device, onChoose, onClose }: {
  /** Base de la que se elige; null: cerrada. */
  device: Device | null;
  onChoose: (address: string | null) => void;
  onClose: () => void;
}) {
  const t = useTranslations('Devices');
  const locale = useLocale();
  const seen = device?.nearby?.devices ?? [];
  const chosen = device?.band ?? null;
  // La elegida sale aunque ahora no se vea.
  const bands: Peripheral[] = chosen && !seen.some((b) => b.address === chosen.address) ? [chosen, ...seen] : seen;

  const option = (address: string | null, name: string, detail: string) => {
    const active = (chosen?.address ?? null) === address;
    return (
      <li key={address ?? ''}>
        <button
          type="button"
          aria-current={active ? 'true' : undefined}
          onClick={() => onChoose(address)}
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
    <Sheet open={device !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="bottom" className="mx-auto flex max-h-[80dvh] max-w-lg flex-col gap-0 rounded-t-2xl bg-card p-0">
        <div className="px-5 pb-1 pt-5 pr-12">
          <SheetTitle>{t('band.choose')}</SheetTitle>
          <SheetDescription className="text-xs">{seen.length === 0 ? t('band.none') : t('band.hint')}</SheetDescription>
        </div>
        <ul className="space-y-3 overflow-y-auto p-5 pb-[calc(1.75rem+env(safe-area-inset-bottom))]">
          {option(null, t('band.auto'), t('band.autoHint'))}
          {bands.map((band) =>
            option(
              band.address,
              band.name,
              seen.some((b) => b.address === band.address) ? t('band.seen', { when: ago(device!.nearby!.at, locale) }) : t('band.unseen'),
            ),
          )}
        </ul>
      </SheetContent>
    </Sheet>
  );
}

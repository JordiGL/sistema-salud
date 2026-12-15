'use client';

import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Copy, Wifi } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Device } from '@/lib/api';

/** El código con el que se pone la wifi en la base, y el botón para pedirlo. */
export function WifiRow({ device, busy, onChange }: { device: Device; busy: boolean; onChange: () => void }) {
  const t = useTranslations('Devices');
  if (!device.wifiCode) return null;
  const code = device.wifiCode;

  const copy = () =>
    navigator.clipboard.writeText(code).then(
      () => toast.success(t('copied')),
      () => toast.error(t('error')),
    );

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border px-4 py-3">
      <Wifi size={18} aria-hidden className="shrink-0 text-primary" />
      <div className="min-w-32 flex-1">
        <p className="text-sm font-medium">{t('wifi.title')}</p>
        <p className="text-xs text-muted-foreground">
          {t('wifi.code')}{' '}
          <button type="button" onClick={() => void copy()} aria-label={t('wifi.copy', { code })} title={t('wifi.copy', { code })} className="inline-flex items-center gap-1 rounded font-mono font-semibold text-foreground hover:text-primary">
            {code} <Copy size={12} aria-hidden />
          </button>
        </p>
      </div>
      <Button variant="outline" onClick={onChange} disabled={busy} aria-haspopup="dialog" className="ml-auto">
        {t('wifi.change')}
      </Button>
    </div>
  );
}

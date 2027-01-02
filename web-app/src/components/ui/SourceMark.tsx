'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Bluetooth, Router } from 'lucide-react';
import type { Metric } from '@/types/metrics';
import { sourcesOf } from '@/lib/source';
import { measureValue, type ProfileMeasure } from '@/lib/measures';
import { useValueInfo } from '@/components/custom-measures-provider';
import { useMeasureName } from '@/hooks/useMeasureName';
import { APP_TIME_ZONE } from '@/config/time';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

const UNITS: Partial<Record<ProfileMeasure, string>> = { bloodPressure: 'mmHg', pulse: 'bpm', spo2: '%', weight: 'kg' };

/**
 * Icono junto a un valor tomado con un aparato. Al tocarlo, una ventana con el valor
 * y el aparato. En los valores escritos a mano no sale nada.
 */
export function SourceMark({ metric, value }: { metric: Metric; value: ProfileMeasure }) {
  const device = sourcesOf(metric)[value];
  return device === undefined ? null : <Mark metric={metric} value={value} device={device} />;
}

function Mark({ metric, value, device }: { metric: Metric; value: ProfileMeasure; device: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const name = useMeasureName()(value);
  const info = useValueInfo();
  const [open, setOpen] = useState(false);

  const Icon = metric.source === 'device' ? Router : Bluetooth;
  const label = [t(`Export.sources.${metric.source as 'bluetooth' | 'device'}`), device].filter(Boolean).join(' · ');
  const date = new Date(metric.createdAt);
  return (
    <>
      <button
        type="button"
        className="-my-2 inline-flex shrink-0 rounded-sm p-2 align-middle text-muted-foreground hover:text-foreground"
        aria-label={`${name}: ${label}`}
        title={label}
        onClick={() => setOpen(true)}
      >
        <Icon size={13} aria-hidden />
      </button>
      <ConfirmDialog
        open={open}
        icon={<Icon size={22} />}
        title={name}
        cancelLabel={t('History.close')}
        onCancel={() => setOpen(false)}
      >
        <p className="flex items-baseline justify-center gap-1.5">
          <span className="text-5xl font-bold tabular-nums text-foreground">{measureValue(metric, value)}</span>
          <span className="text-sm text-muted-foreground">{UNITS[value] ?? info(value)?.unit}</span>
        </p>
        <div className="space-y-1 text-center text-sm text-muted-foreground">
          <p className="break-words text-foreground">{label}</p>
          <p>
            {date.toLocaleDateString(locale, { timeZone: APP_TIME_ZONE })} - {date.toLocaleTimeString(locale, { timeZone: APP_TIME_ZONE, hour: '2-digit', minute: '2-digit' })}
          </p>
        </div>
      </ConfirmDialog>
    </>
  );
}

'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Bluetooth, Router } from 'lucide-react';
import type { Metric } from '@/types/metrics';
import { fromDevice } from '@/lib/source';

/**
 * Icono de las mediciones tomadas con un aparato. Al pasar el ratón o tocarlo, cuál ha sido.
 * En las escritas a mano no sale nada.
 */
export function SourceMark({ metric }: { metric: Metric }) {
  const t = useTranslations('Export.sources');
  const [open, setOpen] = useState(false);
  if (!fromDevice(metric)) return null;

  const Icon = metric.source === 'device' ? Router : Bluetooth;
  const label = [t(metric.source as 'bluetooth' | 'device'), metric.sourceName].filter(Boolean).join(' · ');
  return (
    <button
      type="button"
      className="-my-1 inline-flex min-w-0 items-center gap-1 rounded-sm p-1 text-xs font-normal text-muted-foreground hover:text-foreground"
      aria-label={label}
      aria-expanded={open}
      title={label}
      onClick={() => setOpen((v) => !v)}
    >
      <Icon size={12} aria-hidden className="shrink-0" />
      {open && <span className="truncate animate-in fade-in duration-200">{metric.sourceName || t(metric.source as 'bluetooth' | 'device')}</span>}
    </button>
  );
}

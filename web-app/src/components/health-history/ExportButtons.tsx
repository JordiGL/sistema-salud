'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Braces, Code, Table } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useThresholds } from '@/components/thresholds/ThresholdsContext';
import { downloadBackup, downloadCSV, downloadXML } from '@/lib/export-utils';
import type { HealthEvent, Metric } from '@/types/metrics';

/** Exportación del historial: CSV y XML (mediciones y eventos) y copia completa en JSON. */
export function ExportButtons({
  metrics,
  events,
  className = '',
}: {
  metrics: Metric[];
  events: HealthEvent[];
  className?: string;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const { thresholds } = useThresholds();
  const all = [...metrics, ...events];

  const buttonClass = 'h-8 px-2 text-muted-foreground hover:text-foreground';
  const divider = <div className="w-px h-4 bg-border mx-1" />;

  return (
    <div className={`flex items-center justify-center bg-card rounded-lg border border-border p-1 shadow-sm ${className}`}>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => downloadCSV(all, 'historial_salud', t, locale)}
        className={buttonClass}
        title={t('Dashboard.downloadCSV')}
      >
        <Table size={16} className="mr-1" /> <span className="text-xs font-medium">CSV</span>
      </Button>
      {divider}
      <Button
        variant="ghost"
        size="sm"
        onClick={() => downloadXML(all, 'historial_salud', t, locale)}
        className={buttonClass}
        title={t('Dashboard.downloadXML')}
      >
        <Code size={16} className="mr-1" /> <span className="text-xs font-medium">XML</span>
      </Button>
      {divider}
      <Button
        variant="ghost"
        size="sm"
        onClick={() => downloadBackup({ metrics, events, thresholds }, 'copia_vitalai')}
        className={buttonClass}
        title={t('Dashboard.downloadBackup')}
      >
        <Braces size={16} className="mr-1" /> <span className="text-xs font-medium">JSON</span>
      </Button>
    </div>
  );
}

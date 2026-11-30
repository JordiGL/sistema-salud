'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Braces, Code, Table } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useThresholds } from '@/components/thresholds/ThresholdsContext';
import { downloadBackup, downloadCSV, downloadXML } from '@/lib/export-utils';
import type { HealthEvent, Metric } from '@/types/metrics';

/** Exportación (historial y gráficas): CSV y XML (mediciones y eventos) y copia completa en JSON. */
export function ExportButtons({
  metrics,
  events,
  fileName = 'historial_salud',
  backupName = 'copia_vitalai',
  className = '',
}: {
  metrics: Metric[];
  events: HealthEvent[];
  fileName?: string;
  /** Nombre del JSON (datos y umbrales, el mismo formato que la copia completa). */
  backupName?: string;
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
        onClick={() => downloadCSV(all, fileName, t, locale)}
        className={buttonClass}
        title={t('Dashboard.downloadCSV')}
      >
        <Table size={16} className="mr-1" /> <span className="text-xs font-medium">CSV</span>
      </Button>
      {divider}
      <Button
        variant="ghost"
        size="sm"
        onClick={() => downloadXML(all, fileName, t, locale)}
        className={buttonClass}
        title={t('Dashboard.downloadXML')}
      >
        <Code size={16} className="mr-1" /> <span className="text-xs font-medium">XML</span>
      </Button>
      {divider}
      <Button
        variant="ghost"
        size="sm"
        onClick={() => downloadBackup({ metrics, events, thresholds }, backupName)}
        className={buttonClass}
        title={t('Dashboard.downloadBackup')}
      >
        <Braces size={16} className="mr-1" /> <span className="text-xs font-medium">JSON</span>
      </Button>
    </div>
  );
}

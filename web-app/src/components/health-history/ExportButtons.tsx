'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Braces, Code, FileText, Table } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useThresholds } from '@/components/thresholds/ThresholdsContext';
import { downloadBackup, downloadCSV, downloadXML } from '@/lib/export-utils';
import type { HealthEvent, Metric } from '@/types/metrics';
import { ReportDialog } from '@/components/report/ReportDialog';
import { useHasModule } from '@/components/modules-provider';

/** Exportación (historial y gráficas): CSV y XML (mediciones y eventos) y copia completa en JSON. */
export function ExportButtons({
  metrics,
  events,
  fileName = 'historial_salud',
  backupName = 'copia_vitalai',
  className = '',
  report = false,
}: {
  metrics: Metric[];
  events: HealthEvent[];
  fileName?: string;
  /** Nombre del JSON (datos y umbrales, el mismo formato que la copia completa). */
  backupName?: string;
  className?: string;
  /** Añade el botón del informe para el médico (solo en Registros). */
  report?: boolean;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const { thresholds } = useThresholds();
  const [reportOpen, setReportOpen] = useState(false);
  const reportModule = useHasModule('report');
  const all = [...metrics, ...events];

  // En móvil, sin iconos: los cuatro botones caben en una línea.
  const buttonClass = 'h-8 px-1 sm:px-2 flex-1 sm:flex-none text-muted-foreground hover:text-foreground';
  const divider = <div className="w-px h-4 bg-border mx-1" />;

  // Los módulos desactivados de la cuenta no se muestran.
  const downloads = useHasModule('exports');
  const showReport = report && reportModule;
  if (!downloads && !showReport) return null;

  return (
    <div className={`flex items-center justify-center bg-card rounded-lg border border-border p-1 shadow-sm ${className}`}>
      {downloads && (
        <>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => downloadCSV(all, fileName, t, locale)}
            className={buttonClass}
            title={t('Dashboard.downloadCSV')}
          >
            <Table size={16} className="mr-1 hidden sm:block" /> <span className="text-xs font-medium">CSV</span>
          </Button>
          {divider}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => downloadXML(all, fileName, t, locale)}
            className={buttonClass}
            title={t('Dashboard.downloadXML')}
          >
            <Code size={16} className="mr-1 hidden sm:block" /> <span className="text-xs font-medium">XML</span>
          </Button>
          {divider}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => downloadBackup({ metrics, events, thresholds }, backupName)}
            className={buttonClass}
            title={t('Dashboard.downloadBackup')}
          >
            <Braces size={16} className="mr-1 hidden sm:block" /> <span className="text-xs font-medium">JSON</span>
          </Button>
        </>
      )}
      {showReport && (
        <>
          {downloads && divider}
          <Button variant="ghost" size="sm" onClick={() => setReportOpen(true)} className={buttonClass} title={t('Report.buttonTitle')}>
            <FileText size={16} className="mr-1 hidden sm:block" /> <span className="text-xs font-medium">{t('Report.button')}</span>
          </Button>
          <ReportDialog open={reportOpen} onOpenChange={setReportOpen} />
        </>
      )}
    </div>
  );
}

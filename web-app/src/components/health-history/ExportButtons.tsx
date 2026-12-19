'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Braces, Code, FileText, Table } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useThresholds } from '@/components/thresholds/ThresholdsContext';
import { useOptions } from '@/components/options-provider';
import { useCustomMeasures } from '@/components/custom-measures-provider';
import { downloadBackup, downloadCSV, downloadXML } from '@/lib/export-utils';
import type { HealthEvent, Metric } from '@/types/metrics';
import { ReportDialog } from '@/components/report/ReportDialog';
import { useOlderMetrics } from './older-metrics';
import { useHasModule } from '@/components/modules-provider';

/** Exportación (historial y gráficas): CSV y XML (mediciones y eventos) y copia completa en JSON. */
export function ExportButtons({
  metrics,
  events,
  fileName = 'historial_salud',
  backupName = 'copia_vitalai',
  className = '',
  report = false,
  wholeHistory = false,
}: {
  metrics: Metric[];
  events: HealthEvent[];
  fileName?: string;
  /** Nombre del JSON (datos y umbrales, el mismo formato que la copia completa). */
  backupName?: string;
  className?: string;
  /** Añade el botón del informe para el médico (solo en Registros). */
  report?: boolean;
  /** Se descarga el historial entero: si faltan registros por cargar, se piden antes. */
  wholeHistory?: boolean;
}) {
  const tFixed = useTranslations();
  const options = useOptions();
  const { custom } = useCustomMeasures();
  // Las opciones propias (`custom:…`) no están en las traducciones: se pone su nombre.
  const t = ((key: string) => {
    const own = /^(HealthEvents\.types|ContextOptions|LocationOptions)\.(custom:[0-9a-f]{8})$/.exec(key);
    if (!own) return tFixed(key);
    const kind = own[1] === 'HealthEvents.types' ? 'event' : own[1] === 'ContextOptions' ? 'context' : 'location';
    return options.label(kind, own[2]);
  }) as typeof tFixed;
  const locale = useLocale();
  const { thresholds } = useThresholds();
  const [reportOpen, setReportOpen] = useState(false);
  const reportModule = useHasModule('report');
  const older = useOlderMetrics();

  // Las mediciones que se descargan; si no se pueden completar, no se descarga a medias.
  const withMetrics = async (download: (list: Metric[]) => void) => {
    const list = wholeHistory && older.count > 0 ? await older.loadAll() : metrics;
    if (list) download(list);
  };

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
            onClick={() => void withMetrics((list) => downloadCSV([...list, ...events], fileName, t, locale, custom))}
            className={buttonClass}
            title={t('Dashboard.downloadCSV')}
          >
            <Table size={16} className="mr-1 hidden sm:block" /> <span className="text-xs font-medium">CSV</span>
          </Button>
          {divider}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void withMetrics((list) => downloadXML([...list, ...events], fileName, t, locale, custom))}
            className={buttonClass}
            title={t('Dashboard.downloadXML')}
          >
            <Code size={16} className="mr-1 hidden sm:block" /> <span className="text-xs font-medium">XML</span>
          </Button>
          {divider}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void withMetrics((list) => downloadBackup({ metrics: list, events, thresholds }, backupName))}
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

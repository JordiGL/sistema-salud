'use client';

import { useMemo, type ReactNode } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { ArrowLeft, Printer } from 'lucide-react';
import type { HealthEvent, Metric } from '@/types/metrics';
import type { ThresholdConfig } from '@/types/thresholds';
import { computeStatuses, type MetricStatuses } from '@/lib/thresholds';
import {
  REPORT_CHARTS, SIMPLE_ALERTS, reportMeasures, changePct, filterPeriod, lastEventPerType, summarize,
  type ReportEvents, type ReportPeriod, type ReportSection, type ReportType,
} from '@/lib/report';
import { sourcesOf } from '@/lib/source';
import { APP_TIME_ZONE } from '@/config/time';
import { chartConfigFor } from '@/components/charts/chart-configs';
import { isCustomKey, type CustomMeasure } from '@/lib/custom-measures';
import { StatusValue } from '@/components/ui/StatusValue';
import { Button } from '@/components/ui/button';
import { isExtraMeasure } from '@/lib/extra-measures';
import { useOptions } from '@/components/options-provider';
import { useMetricManager } from '@/hooks/useMetricManager';
import { LabTable } from './LabTable';
import { ReportChart } from './ReportChart';
import { TemplateMissing, TemplateSummary } from './TemplateSummary';
import { CHART_MEASURE, type ProfileMeasure } from '@/lib/measures';

const CHART_TITLES = { bp: 'bpTitle', pulse: 'pulseTitle', spo2: 'spo2Title', ca125: 'ca125Title', weight: 'weightTitle' } as const;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-base font-bold border-b border-border pb-1 mb-3 break-after-avoid">{title}</h2>
      {children}
    </section>
  );
}

/**
 * Informe de un periodo. Sencillo: resumen, eventos y las últimas alertas.
 * Completo: además las gráficas y todas las mediciones fuera de rango.
 */
export function HealthReport({ template, type, eventsMode = 'all', metrics, events, thresholds, period, sections, profileName, custom = [] }: {
  /** La plantilla elegida; `notCarried`, lo que pide y el perfil ya no lleva. */
  template?: { name: string; notCarried: { key: ProfileMeasure; name?: string }[] };
  /** Medidas propias del perfil (nombre, unidad y límites). */
  custom?: CustomMeasure[];
  /** De quién es (con varios perfiles). */
  profileName?: string;
  metrics: Metric[];
  events: HealthEvent[];
  type: ReportType;
  eventsMode?: ReportEvents;
  thresholds: ThresholdConfig;
  period: ReportPeriod;
  sections: ReportSection[];
}) {
  const t = useTranslations('Report');
  const tAll = useTranslations();
  const options = useOptions();
  const locale = useLocale();
  const { renderContext } = useMetricManager();

  const charts = [...REPORT_CHARTS, ...custom.map(m => m.key)].filter(c => sections.includes(c));
  const statuses = useMemo(() => computeStatuses(metrics, thresholds, custom), [metrics, thresholds, custom]);
  const inPeriod = useMemo(() => filterPeriod(metrics, events, period), [metrics, events, period]);
  const summary = useMemo(() => summarize(inPeriod.metrics, statuses, charts, custom), [inPeriod.metrics, statuses, charts, custom]);
  // Con plantilla, sin gráficas de un solo punto: los análisis suelen traer un valor por periodo.
  const drawn = charts.filter(c => summary.some(s => s.measure.chart === c && s.count >= (template ? 2 : 1)));
  // Los análisis van juntos en una tabla; el CA-125, con su gráfica, como siempre.
  const labRows = drawn.flatMap(chart => {
    const config = chart === 'ca125' ? null : chartConfigFor(chart, custom);
    if (config?.form !== 'lab') return [];
    const measure = config.series[0];
    return [{ chart, name: measure.label ?? tAll(`ExtraMeasures.${measure.labelKey}`), config, metrics: inPeriod.metrics.filter(m => measure.getValue(m) !== null) }];
  });
  const figures = drawn.filter(chart => !labRows.some(row => row.chart === chart));
  const measures = reportMeasures(custom).filter(m => charts.includes(m.chart));

  const num = (value: number, decimals: number) => value.toLocaleString(locale, { maximumFractionDigits: decimals });
  const day = (date: string) =>
    new Date(`${date}T12:00:00Z`).toLocaleDateString(locale, { timeZone: APP_TIME_ZONE, day: 'numeric', month: 'long', year: 'numeric' });
  const dateTime = (value: string) =>
    new Date(value).toLocaleString(locale, { timeZone: APP_TIME_ZONE, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const shortDate = (value: string) =>
    new Date(value).toLocaleDateString(locale, { timeZone: APP_TIME_ZONE, day: '2-digit', month: '2-digit', year: '2-digit' });
  const measureName = (key: keyof MetricStatuses) => custom.find(m => m.key === key)?.name ?? (isExtraMeasure(key) ? tAll(`ExtraMeasures.${key}`) : tAll(`Thresholds.metrics.${key}`));
  const eventName = (type: string) => options.label('event', type);

  // Cuántas de las mediciones del periodo se tomaron con un aparato, y con cuáles.
  const shownKeys = measures.map(m => (isCustomKey(m.chart) ? m.chart : CHART_MEASURE[m.chart]));
  const measured = inPeriod.metrics.flatMap(m => {
    const sources = sourcesOf(m);
    const names = shownKeys.flatMap(key => sources[key] ?? []);
    return names.length ? [names] : [];
  });
  const devices = [...new Set(measured.flat().filter(Boolean))].join(', ');

  const full = type === 'full';
  // Último de cada tipo: el más reciente hasta el final del periodo, aunque sea de antes.
  const shownEvents = eventsMode === 'last' ? lastEventPerType(events, period) : inPeriod.events;
  // Completo: todo lo que esté fuera de rango. Sencillo: solo las alertas, las más recientes primero.
  const outOfRange = full
    ? inPeriod.metrics.filter(m => measures.some(ms => (statuses.get(m.id)?.[ms.key] ?? 'normal') !== 'normal'))
    : inPeriod.metrics.filter(m => measures.some(ms => statuses.get(m.id)?.[ms.key] === 'danger')).slice(-SIMPLE_ALERTS).reverse();
  const shown = (m: Metric, key: keyof MetricStatuses) => full || statuses.get(m.id)?.[key] === 'danger';

  return (
    <div className="min-h-screen bg-white text-slate-900 print:min-h-0">
      {/* Barra de pantalla: no sale en el papel. */}
      <div className="print:hidden sticky top-0 z-10 border-b border-border bg-card/95 text-foreground">
        <div className="mx-auto max-w-[800px] px-4 py-3 flex flex-wrap items-center gap-3">
          <Button variant="ghost" size="sm" asChild>
            <Link href={`/${locale}`}><ArrowLeft size={16} className="mr-1" /> {t('back')}</Link>
          </Button>
          <Button size="sm" className="ml-auto" onClick={() => window.print()}>
            <Printer size={16} className="mr-1" /> {t('print')}
          </Button>
          <p className="w-full text-xs text-muted-foreground">{t('printHint')}</p>
        </div>
      </div>

      <main className="report-sheet mx-auto max-w-[800px] px-4 py-6 print:p-0 print:max-w-none text-sm">
        <header className="flex flex-wrap items-end justify-between gap-2 border-b-2 border-slate-900 pb-3">
          <div>
            <h1 className="text-2xl font-bold">{template?.name ?? t('title')}{profileName && ` · ${profileName}`} <span className="text-base font-medium text-muted-foreground">· {t(`types.${type}`)}</span></h1>
            <p className="text-base font-medium">{t('periodValue', { from: day(period.from), to: day(period.to) })}</p>
          </div>
          <p className="text-xs text-muted-foreground">
            Vitalai · {t('generated', { date: new Date().toLocaleDateString(locale, { timeZone: APP_TIME_ZONE, day: 'numeric', month: 'long', year: 'numeric' }) })}
          </p>
        </header>

        {!template && summary.length === 0 && shownEvents.length === 0 && (
          <p className="mt-8 text-muted-foreground">{t('noData')}</p>
        )}

        {/* Solo se muestran los apartados con información. */}
        {template && (
          <TemplateSummary metrics={metrics} period={period} charts={charts} custom={custom} statuses={statuses} thresholds={thresholds} />
        )}

        {!template && summary.length > 0 && (
          <Section title={t('summary')}>
              <div className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" role="region" tabIndex={0} aria-label={t('summary')}>
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-border text-xs text-muted-foreground">
                      <th className="py-1.5 pr-2 font-semibold">{t('measure')}</th>
                      <th className="py-1.5 px-2 font-semibold text-right">{t('last')}</th>
                      <th className="py-1.5 px-2 font-semibold text-right">{t('avg')}</th>
                      <th className="py-1.5 px-2 font-semibold text-right">{t('min')}</th>
                      <th className="py-1.5 px-2 font-semibold text-right">{t('max')}</th>
                      <th className="py-1.5 px-2 font-semibold text-right">{t('count')}</th>
                      <th className="py-1.5 pl-2 font-semibold text-right">{t('outOfRange')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.map(({ measure, last, lastAt, avg, min, max, count, outOfRange: out }) => {
                      return (
                      <tr key={measure.key} className="border-b border-border/60 break-inside-avoid">
                        <td className="py-1.5 pr-2 font-medium">{measureName(measure.key)} <span className="text-xs text-muted-foreground">({measure.unit})</span></td>
                        <td className="py-1.5 px-2 text-right font-bold tabular-nums align-top">
                          <StatusValue value={num(last, measure.decimals)} status={statuses.get(inPeriod.metrics.findLast(m => measure.getValue(m) !== null)?.id ?? '')?.[measure.key] ?? 'normal'} />
                          {/* Fecha de ese último valor, debajo y en pequeño. */}
                          <span className="block text-[11px] font-normal text-muted-foreground whitespace-nowrap">{shortDate(lastAt)}</span>
                        </td>
                        <td className="py-1.5 px-2 text-right tabular-nums">{measure.noAvg ? <span className="text-muted-foreground">—</span> : num(avg, measure.decimals)}</td>
                        <td className="py-1.5 px-2 text-right tabular-nums">{num(min, measure.decimals)}</td>
                        <td className="py-1.5 px-2 text-right tabular-nums">{num(max, measure.decimals)}</td>
                        <td className="py-1.5 px-2 text-right tabular-nums">{count}</td>
                        <td className="py-1.5 pl-2 text-right tabular-nums">{out > 0 ? <StatusValue value={out} status="warning" /> : 0}</td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
          </Section>
        )}

        {full && drawn.length > 0 && (
          <Section title={t('charts')}>
            <div className="space-y-6">
              {figures.map(chart => {
                const config = chartConfigFor(chart, custom);
                if (!config) return null;
                const chartMetrics = inPeriod.metrics.filter(m => config.series[0].getValue(m) !== null);
                if (chartMetrics.length === 0) return null;
                const rows = summary.filter(s => s.measure.chart === chart);
                return (
                  <figure key={chart} className="break-inside-avoid">
                    <figcaption className="font-semibold mb-1">{isCustomKey(chart) ? measureName(chart) : isExtraMeasure(chart) ? tAll(`ExtraMeasures.${chart}`) : tAll(`Charts.${CHART_TITLES[chart]}`)}</figcaption>
                    <ReportChart config={config} metrics={chartMetrics} allMetrics={metrics} events={inPeriod.events} statuses={statuses} thresholds={thresholds} />
                    <p className="mt-1 text-xs text-muted-foreground">
                      {rows.map(({ measure, first, last }) => {
                        const pct = changePct(first, last);
                        const text = t('evolution', { label: measureName(measure.key), from: num(first, measure.decimals), to: num(last, measure.decimals), unit: measure.unit });
                        return <span key={measure.key} className="mr-3 inline-block">{text}{pct !== null && pct !== 0 ? ` (${pct > 0 ? '+' : ''}${num(pct, 1)} %)` : ''}</span>;
                      })}
                    </p>
                  </figure>
                );
              })}
              {labRows.length > 0 && <LabTable rows={labRows} statuses={statuses} thresholds={thresholds} />}
            </div>
          </Section>
        )}

        {sections.includes('events') && shownEvents.length > 0 && (
          <Section title={eventsMode === 'last' ? t('lastEvent') : t('eventsTitle')}>
              <ul className="space-y-1">
                {shownEvents.map(e => (
                  <li key={e.id} className="flex gap-3 break-inside-avoid">
                    <span className="w-36 shrink-0 tabular-nums whitespace-nowrap text-muted-foreground">{dateTime(e.date || e.createdAt)}</span>
                    <span>
                      <span className="font-semibold">{eventName(e.type)}</span>
                      {e.notes && <span className="text-muted-foreground italic"> · {e.notes}</span>}
                    </span>
                  </li>
                ))}
              </ul>
          </Section>
        )}

        {outOfRange.length > 0 && (
          <Section title={full ? t('outTitle') : t('recentAlerts')}>
              <div className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" role="region" tabIndex={0} aria-label={full ? t('outTitle') : t('recentAlerts')}>
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-border text-xs text-muted-foreground">
                      <th className="py-1.5 pr-2 font-semibold">{t('date')}</th>
                      <th className="py-1.5 px-2 font-semibold">{t('values')}</th>
                      <th className="py-1.5 pl-2 font-semibold">{t('notes')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {outOfRange.map(m => {
                      const s = statuses.get(m.id);
                      return (
                        <tr key={m.id} className="border-b border-border/60 align-top break-inside-avoid">
                          <td className="py-1.5 pr-2 tabular-nums whitespace-nowrap">{dateTime(m.createdAt)}</td>
                          <td className="py-1.5 px-2">
                            <span className="flex flex-wrap gap-x-3 gap-y-0.5">
                              {measures.map(ms => {
                                const value = ms.getValue(m);
                                // En el sencillo, solo los valores en alerta.
                                if (value === null || !shown(m, ms.key)) return null;
                                return (
                                  <span key={ms.key} className="whitespace-nowrap">
                                    <span className="text-xs text-muted-foreground">{measureName(ms.key)} </span>
                                    <span className="font-semibold"><StatusValue value={`${num(value, ms.decimals)} ${ms.unit}`} status={s?.[ms.key] ?? 'normal'} /></span>
                                  </span>
                                );
                              })}
                            </span>
                          </td>
                          <td className="py-1.5 pl-2 text-muted-foreground">
                            {[m.measurementContext && renderContext(m.measurementContext), m.notes].filter(Boolean).join(' · ')}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
          </Section>
        )}

        {template && <TemplateMissing charts={charts} notCarried={template.notCarried} metrics={metrics} period={period} custom={custom} />}

        {measured.length > 0 && (
          <p className="mt-8 border-t border-border pt-2 text-xs text-muted-foreground break-inside-avoid">
            {t('fromDevice', { count: measured.length, devices: devices || '—' })}
          </p>
        )}

        {template && <p className="mt-4 text-xs text-muted-foreground break-inside-avoid">{t('disclaimer')}</p>}
      </main>
    </div>
  );
}

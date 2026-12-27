'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { Metric } from '@/types/metrics';
import type { ThresholdConfig } from '@/types/thresholds';
import { rangeLevels, type MetricStatuses } from '@/lib/thresholds';
import { latestValues, type LatestValue, type ReportChart, type ReportPeriod } from '@/lib/report';
import { APP_TIME_ZONE } from '@/config/time';
import { MEASURE_GROUPS, groupOf, isCustomKey, type CustomMeasure } from '@/lib/custom-measures';
import { SECTION_ORDER, sectionOf } from '@/lib/lab/sections';
import { CHART_MEASURE, isMeasure, type ProfileMeasure } from '@/lib/measures';
import { isExtraMeasure } from '@/lib/extra-measures';
import { StatusValue } from '@/components/ui/StatusValue';

const measureOf = (chart: ReportChart): ProfileMeasure => (isCustomKey(chart) ? chart : CHART_MEASURE[chart]);

/** Nombres en el informe, que no tiene los proveedores de las pantallas. */
function useReportNames(custom: readonly CustomMeasure[]) {
  const tAll = useTranslations();
  return {
    value: (key: keyof MetricStatuses) =>
      custom.find(m => m.key === key)?.name ?? (isExtraMeasure(key) ? tAll(`ExtraMeasures.${key}`) : tAll(`Thresholds.metrics.${key}`)),
    measure: (measure: ProfileMeasure) => {
      if (isCustomKey(measure)) return custom.find(m => m.key === measure)?.name ?? '';
      if (isMeasure(measure)) return tAll(`Tabs.${measure === 'bloodPressure' ? 'bp' : measure}`);
      return tAll(`ExtraMeasures.${measure}`);
    },
  };
}

/**
 * Resumen de un informe con plantilla: por grupos y apartados, con el último valor (aunque sea
 * anterior al periodo), el anterior, el cambio y el rango de aviso. No interpreta nada.
 */
export function TemplateSummary({ metrics, period, charts, custom, statuses, thresholds }: {
  metrics: Metric[];
  period: ReportPeriod;
  charts: ReportChart[];
  custom: CustomMeasure[];
  statuses: Map<string, MetricStatuses>;
  thresholds: ThresholdConfig;
}) {
  const t = useTranslations('Report');
  const tGroups = useTranslations('OptionLists.measures.groups');
  const tTemplates = useTranslations('ReportTemplates');
  const tSections = useTranslations('LabImport.sections');
  const locale = useLocale();
  const names = useReportNames(custom);
  const { rows } = latestValues(metrics, period, charts, custom);
  if (rows.length === 0) return null;

  const num = (value: number, decimals: number) => value.toLocaleString(locale, { maximumFractionDigits: decimals });
  const date = (value: string) =>
    new Date(value).toLocaleDateString(locale, { timeZone: APP_TIME_ZONE, day: '2-digit', month: '2-digit', year: '2-digit' });
  const range = ({ measure }: LatestValue) => {
    const rule = isCustomKey(measure.key) ? custom.find(m => m.key === measure.key) : thresholds[measure.key];
    const levels = rule && rangeLevels(rule);
    // El límite que antes avisa: puede haber solo el de alerta.
    const limits = (side: 'min' | 'max') => [levels?.warning[side], levels?.danger[side]].filter((v): v is number => typeof v === 'number');
    const min = limits('min').length ? Math.max(...limits('min')) : null;
    const max = limits('max').length ? Math.min(...limits('max')) : null;
    if (min !== null && max !== null) return `${num(min, measure.decimals)} – ${num(max, measure.decimals)}`;
    if (min !== null) return `≥ ${num(min, measure.decimals)}`;
    return max !== null ? `≤ ${num(max, measure.decimals)}` : '—';
  };

  // Los grupos del menú y, dentro de «Análisis», sus apartados.
  const groupRows = (row: LatestValue) => groupOf(measureOf(row.measure.chart), custom);
  const groups = MEASURE_GROUPS.flatMap(group => {
    const own = rows.filter(row => groupRows(row) === group);
    if (group !== 'lab') return [{ label: tGroups(group), rows: own }];
    return SECTION_ORDER.map(section => ({
      label: `${tGroups(group)} · ${section === 'other' ? tTemplates('otherTests') : section === 'blood' ? tTemplates('blood') : tSections(section)}`,
      rows: own.filter(row => sectionOf(row.measure.key, names.value(row.measure.key)) === section),
    }));
  }).filter(group => group.rows.length > 0);

  return (
    <section className="mt-8">
      <h2 className="text-base font-bold border-b border-border pb-1 mb-3 break-after-avoid">{t('summary')}</h2>
      <div className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" role="region" tabIndex={0} aria-label={t('summary')}>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground">
              <th className="py-1.5 pr-2 font-semibold">{t('measure')}</th>
              <th className="py-1.5 px-2 font-semibold text-right">{t('last')}</th>
              <th className="py-1.5 px-2 font-semibold text-right">{t('previous')}</th>
              <th className="py-1.5 px-2 font-semibold text-right">{t('change')}</th>
              <th className="py-1.5 pl-2 font-semibold text-right">{t('range')}</th>
            </tr>
          </thead>
          {groups.map(group => (
            <tbody key={group.label} className="break-inside-avoid">
              <tr className="border-b border-border">
                <th scope="rowgroup" colSpan={5} className="pt-3 pb-1 text-left text-xs font-bold uppercase tracking-wider">{group.label}</th>
              </tr>
              {group.rows.map(row => {
                const { measure, last, previous } = row;
                return (
                  <tr key={measure.key} className="border-b border-border/60 align-top">
                    <td className="py-1.5 pr-2 font-medium">{names.value(measure.key)} <span className="text-xs text-muted-foreground">({measure.unit})</span></td>
                    <td className="py-1.5 px-2 text-right font-bold tabular-nums">
                      <StatusValue value={num(last.value, measure.decimals)} status={statuses.get(last.id)?.[measure.key] ?? 'normal'} />
                      <span className="block text-[11px] font-normal text-muted-foreground whitespace-nowrap">{date(last.at)}</span>
                      {last.earlier && <span className="block text-[11px] font-normal italic text-muted-foreground">{t('earlier')}</span>}
                    </td>
                    <td className="py-1.5 px-2 text-right tabular-nums">
                      {previous ? num(previous.value, measure.decimals) : '—'}
                      {previous && <span className="block text-[11px] text-muted-foreground whitespace-nowrap">{date(previous.at)}</span>}
                    </td>
                    <td className="py-1.5 px-2 text-right tabular-nums">
                      {previous ? (last.value - previous.value).toLocaleString(locale, { maximumFractionDigits: measure.decimals, signDisplay: 'exceptZero' }) : '—'}
                    </td>
                    <td className="py-1.5 pl-2 text-right tabular-nums whitespace-nowrap">{range(row)}</td>
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      </div>
    </section>
  );
}

/** Lo que la plantilla pide y no está: sin ningún valor y, aparte, lo que el perfil ya no lleva (puede tener datos). */
export function TemplateMissing({ charts, notCarried, metrics, period, custom }: {
  charts: ReportChart[];
  notCarried: { key: ProfileMeasure; name?: string }[];
  metrics: Metric[];
  period: ReportPeriod;
  custom: CustomMeasure[];
}) {
  const t = useTranslations('Report');
  const names = useReportNames(custom);
  const missing = latestValues(metrics, period, charts, custom).missing.map(chart => names.measure(measureOf(chart)));
  const dropped = notCarried.map(m => m.name ?? names.measure(m.key));
  if (missing.length === 0 && dropped.length === 0) return null;
  return (
    <section className="mt-8 break-inside-avoid">
      {missing.length > 0 && (
        <>
          <h2 className="text-base font-bold border-b border-border pb-1 mb-3">{t('missingTitle')}</h2>
          <p>{missing.join(', ')}</p>
        </>
      )}
      {dropped.length > 0 && <p className="mt-2 text-muted-foreground">{t('notCarried', { names: dropped.join(', ') })}</p>}
    </section>
  );
}

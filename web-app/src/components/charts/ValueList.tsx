'use client';

import { useMemo } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { FileText, MapPin } from 'lucide-react';
import type { Metric } from '@/types/metrics';
import { APP_TIME_ZONE } from '@/config/time';
import { useMetricManager } from '@/hooks/useMetricManager';
import { useModalTarget } from '@/hooks/useModalTarget';
import { PAGE_SIZE, usePagedList } from '@/hooks/usePagedList';
import { useMetricStatuses } from '@/components/thresholds/ThresholdsContext';
import { isMine, useAuthorName } from '@/components/profiles/authors-context';
import { ViewNoteModal } from '@/components/modals/ViewNoteModal';
import { ShowMoreButton } from '@/components/health-history/ShowMoreButton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SourceMark } from '@/components/ui/SourceMark';
import { BloodPressureValue, StatusValue } from '@/components/ui/StatusValue';
import type { ProfileMeasure } from '@/lib/measures';
import { valueChange } from '@/lib/stats';
import type { MetricChartConfig } from './chart-types';

/**
 * Los valores de la gráfica, uno por línea y del más nuevo al más antiguo, con lo que cambia
 * cada uno respecto al anterior. En dos o tres columnas si caben.
 */
export function ValueList({ config, data }: {
  config: MetricChartConfig;
  /** Ordenados por fecha: el último es el más reciente. */
  data: Metric[];
}) {
  const t = useTranslations('Charts');
  const viewing = useModalTarget<Metric>();
  const rows = useMemo(() => data.map((metric, i) => ({ metric, previous: data[i - 1] })).reverse(), [data]);
  const { visible, remaining, showMore } = usePagedList(rows);
  // Con alguna nota, todas las filas le guardan sitio: así los contextos quedan alineados.
  const hasNotes = data.some((metric) => metric.notes);
  // Con contextos o lugares, tres columnas solo si cada registro cabe en una línea.
  const hasLabels = data.some((metric) => (config.filterBy === 'context' ? metric.measurementContext : metric.weightLocation));
  const threeColumns = hasLabels ? '@min-[75rem]/values:columns-3' : '@4xl/values:columns-3';

  // Cada tanda reparte sus columnas aparte: «Mostrar más» no mueve lo que ya se leía.
  const pages = Array.from({ length: Math.ceil(visible.length / PAGE_SIZE) }, (_, i) =>
    visible.slice(i * PAGE_SIZE, (i + 1) * PAGE_SIZE),
  );

  return (
    <div className="@container/values">
      {pages.map((page, i) => (
        <ul
          key={i}
          aria-label={t('values')}
          className={`-mb-px gap-0 [column-rule:1px_solid_var(--border)] @2xl/values:columns-2 ${threeColumns} ${i > 0 ? 'animate-in fade-in duration-200' : ''}`}
        >
          {page.map(({ metric, previous }) => (
            <ValueRow
              key={metric.id}
              config={config}
              metric={metric}
              previous={previous}
              hasNotes={hasNotes}
              onViewNote={() => viewing.show(metric)}
            />
          ))}
        </ul>
      ))}
      <ShowMoreButton remaining={remaining} onClick={showMore} />

      {viewing.target && (
        <ViewNoteModal
          isOpen={viewing.isOpen}
          onClose={viewing.close}
          note={viewing.target.notes || ''}
          date={new Date(viewing.target.createdAt)}
        />
      )}
    </div>
  );
}

function ValueRow({ config, metric, previous, hasNotes, onViewNote }: {
  config: MetricChartConfig;
  metric: Metric;
  previous?: Metric;
  hasNotes: boolean;
  onViewNote: () => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const { renderContext, renderLocation } = useMetricManager();
  const statuses = useMetricStatuses(metric.id);
  const author = useAuthorName(metric.createdById);

  const date = new Date(metric.createdAt);
  const values = config.series.map((s) => {
    const key = s.statusKey ?? s.thresholdKey;
    return { value: s.getValue(metric), status: (key && statuses?.[key]) ?? 'normal' };
  });
  const [first, second] = values;

  // Sin color: subir o bajar no es bueno ni malo por sí mismo.
  const changes = previous
    ? config.series.map((s) => valueChange(s.getValue(metric), s.getValue(previous)))
    : [];
  const signed = (change: number | null) => (change === null ? '–' : `${change > 0 ? '+' : change < 0 ? '−' : ''}${Math.abs(change)}`);
  const same = changes.length > 0 && changes.every((change) => change === 0);
  const change = same ? '=' : changes.map(signed).join('/');
  const changeLabel = same ? t('Charts.stats.same') : t('Charts.stats.change', { value: change });

  return (
    <li className="flex min-h-11 break-inside-avoid items-center gap-2 border-b border-border px-4 py-1.5 text-sm hover:bg-hover">
      <div
        className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1"
        title={author ? t('History.recordedBy', { name: isMine(metric.createdById) ? t('History.you') : author }) : undefined}
      >
        <span className="whitespace-nowrap font-medium tabular-nums">
          {date.toLocaleDateString(locale, { timeZone: APP_TIME_ZONE, day: '2-digit', month: '2-digit', year: '2-digit' })}{' '}
          <span className="text-xs font-normal text-muted-foreground">
            {date.toLocaleTimeString(locale, { timeZone: APP_TIME_ZONE, hour: '2-digit', minute: '2-digit' })}
          </span>
        </span>
        {hasNotes && (
          <span className="flex size-[26px] shrink-0">
            {metric.notes && (
              // Tan alto como la etiqueta del contexto; con el dedo se acierta también alrededor.
              <Button variant="outline" size="icon" aria-label={t('History.cols.note')} title={metric.notes} onClick={onViewNote} className="relative size-[26px] rounded-md text-foreground after:absolute after:-inset-2">
                <FileText size={14} />
              </Button>
            )}
          </span>
        )}
        {config.filterBy === 'context' && metric.measurementContext && <Badge>{renderContext(metric.measurementContext)}</Badge>}
        {config.filterBy === 'location' && metric.weightLocation && (
          <Badge><MapPin size={10} /> {renderLocation(metric.weightLocation)}</Badge>
        )}
      </div>

      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-bold tabular-nums">
        <SourceMark metric={metric} value={second ? 'bloodPressure' : (config.series[0].key as ProfileMeasure)} />
        {second ? (
          <BloodPressureValue
            sys={first.value}
            dia={second.value}
            sysStatus={first.status}
            diaStatus={second.status}
            separatorClassName="text-muted-foreground mx-0.5"
          />
        ) : (
          <StatusValue value={first.value} status={first.status} />
        )}
      </span>

      <span className={`shrink-0 whitespace-nowrap text-right text-xs tabular-nums text-muted-foreground ${second ? 'w-14' : 'w-12'}`} title={change ? changeLabel : undefined}>
        {change && (
          <>
            <span aria-hidden>{change}</span>
            <span className="sr-only">{changeLabel}</span>
          </>
        )}
      </span>
    </li>
  );
}

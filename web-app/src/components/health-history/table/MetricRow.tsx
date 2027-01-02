'use client';

import { MapPin } from 'lucide-react';
import type { Metric } from '@/types/metrics';
import { STATUS_COLORS, type HealthStatus } from '@/lib/health-criteria';
import { parseBloodPressure, worstStatus } from '@/lib/thresholds';
import { useMetricStatuses } from '@/components/thresholds/ThresholdsContext';
import { StatusValue, BloodPressureValue } from '@/components/ui/StatusValue';
import { useMetricManager } from '@/hooks/useMetricManager';
import { EXTRA_KEYS } from '@/lib/extra-measures';
import { useCustomMeasures } from '@/components/custom-measures-provider';
import { TableCell, TableRow } from '@/components/ui/table';
import { ActionsCell, DateCell, Empty } from './RowParts';
import { SourceMark } from '@/components/ui/SourceMark';
import { useItemMotion } from '@/lib/item-motion';
import { Badge } from '@/components/ui/badge';
import type { ProfileMeasure } from '@/lib/measures';
import { groupSummary, type HistoryColumn } from '@/lib/history-columns';
import { useTranslations } from 'next-intl';
import { CircleAlert, TriangleAlert } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Fila de una medición, con cada valor coloreado según los umbrales. */
export function MetricRow({
  metric,
  columns,
  showActions,
  showNote,
  showLast,
  onEdit,
  onDelete,
  onViewNote,
  className = '',
}: {
  metric: Metric;
  columns: HistoryColumn[];
  showActions: boolean;
  showNote: boolean;
  showLast: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onViewNote: () => void;
  className?: string;
}) {
  const { renderContext, renderLocation } = useMetricManager();
  const s = useMetricStatuses(metric.id);
  const t = useTranslations('History');
  const valueKeys = [...EXTRA_KEYS, ...useCustomMeasures().custom.map((m) => m.key)];
  const motion = useItemMotion(metric.id);

  const bp = parseBloodPressure(metric.bloodPressure);
  const status = (key: keyof NonNullable<typeof s>): HealthStatus => s?.[key] ?? 'normal';

  // El borde cuenta todas las medidas del registro, también las de columnas ocultas.
  const rowStyles = STATUS_COLORS[worstStatus(
    (['systolic', 'diastolic', 'pulse', 'spo2', 'ca125', 'weight', ...valueKeys] as Parameters<typeof status>[0][]).map(status),
  )];

  /** El valor y, si lo midió un aparato, su marca. */
  const marked = (key: ProfileMeasure, value: ReactNode) => (
    <span className="inline-flex items-center gap-1">
      {value}
      <SourceMark metric={metric} value={key} />
    </span>
  );

  const cells: Record<string, (border?: string) => ReactNode> = {
    createdAt: () => <DateCell date={new Date(metric.createdAt)} authorId={metric.createdById} timeClassName="text-muted-foreground" />,
    bloodPressure: (border) => (
      <TableCell className={border}>
        {metric.bloodPressure ? (
          <span className="inline-flex items-center gap-1 font-medium">
            <BloodPressureValue
              sys={bp?.sys ?? 0}
              dia={bp?.dia ?? 0}
              sysStatus={status('systolic')}
              diaStatus={status('diastolic')}
              separatorClassName="text-muted-foreground/40 mx-0.5"
            />
            <SourceMark metric={metric} value="bloodPressure" />
          </span>
        ) : <Empty />}
      </TableCell>
    ),
    pulse: (border) => (
      <TableCell className={cn('font-medium', border)}>{metric.pulse ? marked('pulse', <StatusValue value={metric.pulse} status={status('pulse')} />) : <Empty />}</TableCell>
    ),
    spo2: (border) => (
      <TableCell className={cn('font-medium', border)}>{metric.spo2 ? marked('spo2', <StatusValue value={metric.spo2} status={status('spo2')} />) : <Empty />}</TableCell>
    ),
    ca125: (border) => (
      <TableCell className={border}>
        {metric.ca125 ? <span className="font-medium"><StatusValue value={metric.ca125} status={status('ca125')} /></span> : <Empty />}
      </TableCell>
    ),
    measurementContext: (border) => (
      <TableCell className={cn('whitespace-nowrap', border)}>
        {metric.measurementContext ? (
          <Badge>{renderContext(metric.measurementContext)}</Badge>
        ) : <Empty />}
      </TableCell>
    ),
    weight: (border) => (
      <TableCell className={border}>
        {metric.weight ? <span className="font-medium">{marked('weight', <StatusValue value={metric.weight} status={status('weight')} />)}</span> : <Empty />}
      </TableCell>
    ),
    weightLocation: (border) => (
      <TableCell className={border}>
        {metric.weightLocation ? (
          <Badge>
            <MapPin size={10} /> {renderLocation(metric.weightLocation)}
          </Badge>
        ) : <Empty />}
      </TableCell>
    ),
  };

  return (
    <TableRow className={`hover:bg-hover transition-colors ${rowStyles.border} ${motion} ${className}`}>
      {columns.map(({ key, inValues, divider, summary }) => {
        const border = divider ? 'border-l border-border' : undefined;
        if (summary) {
          const { kind, count } = groupSummary(metric, summary, (s ?? {}) as Partial<Record<string, string>>);
          const Icon = kind === 'danger' ? CircleAlert : TriangleAlert;
          return (
            <TableCell key={key} className={cn('whitespace-nowrap font-medium', border)}>
              {kind === 'none' && <Empty />}
              {kind === 'ok' && <span className="text-muted-foreground">{t('groupData', { count })}</span>}
              {(kind === 'warning' || kind === 'danger') && (
                <span className={cn('inline-flex items-center gap-1', STATUS_COLORS[kind].text)}>
                  <Icon size={14} aria-hidden />
                  {t('groupOut', { count })}
                </span>
              )}
            </TableCell>
          );
        }
        const value = (metric.values as Record<string, number | string> | undefined)?.[key];
        return (
          <Fragment key={key}>
            {inValues ? (
              <TableCell className={cn('font-medium', border)}>
                {value != null ? marked(key as ProfileMeasure, <StatusValue value={value} status={status(key as Parameters<typeof status>[0])} />) : <Empty />}
              </TableCell>
            ) : (
              cells[key](border)
            )}
          </Fragment>
        );
      })}
      {showLast && (
        <ActionsCell
          notes={metric.notes}
          showNote={showNote}
          onViewNote={onViewNote}
          onEdit={showActions ? onEdit : undefined}
          onDelete={showActions ? onDelete : undefined}
        />
      )}
    </TableRow>
  );
}

'use client';

import { MapPin } from 'lucide-react';
import type { Metric } from '@/types/metrics';
import { STATUS_COLORS, type HealthStatus } from '@/lib/health-criteria';
import { parseBloodPressure, worstStatus } from '@/lib/thresholds';
import { useMetricStatuses } from '@/components/thresholds/ThresholdsContext';
import { StatusValue, BloodPressureValue } from '@/components/ui/StatusValue';
import { useMetricManager } from '@/hooks/useMetricManager';
import { useMeasureName } from '@/hooks/useMeasureName';
import { EXTRA_KEYS } from '@/lib/extra-measures';
import { useCustomMeasures, useValueInfo } from '@/components/custom-measures-provider';
import { TableCell, TableRow } from '@/components/ui/table';
import { ActionsCell, DateCell, Empty, NoteCell } from './RowParts';
import { SourceMark } from '@/components/ui/SourceMark';
import { useItemMotion } from '@/lib/item-motion';

const pill = 'text-xs text-muted-foreground bg-background px-2 py-1 rounded-md border border-border';

/** Fila de una medición, con cada valor coloreado según los umbrales. */
export function MetricRow({
  metric,
  isColumnVisible,
  showActions,
  onEdit,
  onDelete,
  onViewNote,
  className = '',
}: {
  metric: Metric;
  isColumnVisible: (key: string) => boolean;
  showActions: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onViewNote: () => void;
  className?: string;
}) {
  const { renderContext, renderLocation } = useMetricManager();
  const measureName = useMeasureName();
  const s = useMetricStatuses(metric.id);
  const info = useValueInfo();
  // Las de serie nuevas y las propias, todas en la columna «Otras».
  const valueKeys = [...EXTRA_KEYS, ...useCustomMeasures().custom.map((m) => m.key)];
  const motion = useItemMotion(metric.id);

  const bp = parseBloodPressure(metric.bloodPressure);
  const status = (key: keyof NonNullable<typeof s>): HealthStatus => s?.[key] ?? 'normal';

  // El borde de la fila refleja solo las columnas visibles.
  const visibleStatuses: HealthStatus[] = [
    ...(isColumnVisible('bloodPressure') ? [status('systolic'), status('diastolic')] : []),
    ...(isColumnVisible('pulse') ? [status('pulse')] : []),
    ...(isColumnVisible('spo2') ? [status('spo2')] : []),
    ...(isColumnVisible('ca125') ? [status('ca125')] : []),
    ...(isColumnVisible('weight') ? [status('weight')] : []),
    ...(isColumnVisible('values') ? valueKeys.map((key) => status(key)) : []),
  ];
  const rowStyles = STATUS_COLORS[worstStatus(visibleStatuses)];

  return (
    <TableRow className={`hover:bg-hover transition-colors border-l-4 ${rowStyles.border} ${motion} ${className}`}>
      {isColumnVisible('createdAt') && <DateCell date={new Date(metric.createdAt)} authorId={metric.createdById} timeClassName="text-muted-foreground" />}

      {isColumnVisible('bloodPressure') && (
        <TableCell>
          {metric.bloodPressure ? (
            <span className="font-medium">
              <BloodPressureValue
                sys={bp?.sys ?? 0}
                dia={bp?.dia ?? 0}
                sysStatus={status('systolic')}
                diaStatus={status('diastolic')}
                separatorClassName="text-muted-foreground/40 mx-0.5"
              />
            </span>
          ) : <Empty />}
        </TableCell>
      )}
      {isColumnVisible('pulse') && (
        <TableCell className="font-medium">{metric.pulse ? (
          <span className="inline-flex items-center gap-1">
            <StatusValue value={metric.pulse} status={status('pulse')} />
            <SourceMark metric={metric} value="pulse" />
          </span>
        ) : <Empty />}</TableCell>
      )}
      {isColumnVisible('spo2') && (
        <TableCell className="font-medium">{metric.spo2 ? <StatusValue value={metric.spo2} status={status('spo2')} /> : <Empty />}</TableCell>
      )}
      {isColumnVisible('ca125') && (
        <TableCell>
          {metric.ca125 ? <span className="font-medium"><StatusValue value={metric.ca125} status={status('ca125')} /></span> : <Empty />}
        </TableCell>
      )}
      {isColumnVisible('measurementContext') && (
        <TableCell>
          {metric.measurementContext ? (
            <span className={`${pill} font-medium inline-block`}>{renderContext(metric.measurementContext)}</span>
          ) : <Empty />}
        </TableCell>
      )}
      {isColumnVisible('weight') && (
        <TableCell className="border-l border-border">
          {metric.weight ? <span className="font-medium"><StatusValue value={metric.weight} status={status('weight')} /></span> : <Empty />}
        </TableCell>
      )}
      {isColumnVisible('weightLocation') && (
        <TableCell>
          {metric.weightLocation ? (
            <span className={`${pill} flex items-center gap-1 w-fit`}>
              <MapPin size={10} /> {renderLocation(metric.weightLocation)}
            </span>
          ) : <Empty />}
        </TableCell>
      )}
      {isColumnVisible('values') && (
        <TableCell className="border-l border-border">
          {metric.values && Object.keys(metric.values).length ? (
            <div className="flex flex-col gap-0.5">
              {valueKeys.filter((key) => metric.values?.[key] != null).map((key) => (
                <span key={key} className="whitespace-nowrap text-sm">
                  <span className="text-muted-foreground">{measureName(key)} </span>
                  <span className="font-medium"><StatusValue value={metric.values?.[key]} status={status(key)} /></span>
                  <span className="text-xs text-muted-foreground"> {info(key)?.unit}</span>
                </span>
              ))}
            </div>
          ) : <Empty />}
        </TableCell>
      )}
      {isColumnVisible('notes') && (
        <NoteCell
          notes={metric.notes}
          onView={onViewNote}
          buttonClassName="hover:bg-hover"
          iconClassName="text-muted-foreground hover:text-foreground transition-colors"
        />
      )}
      {showActions && (
        <ActionsCell
          onEdit={onEdit}
          onDelete={onDelete}
        />
      )}
    </TableRow>
  );
}

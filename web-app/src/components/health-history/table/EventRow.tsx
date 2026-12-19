'use client';

import { useOptions } from '@/components/options-provider';
import type { CSSProperties } from 'react';
import type { HealthEvent } from '@/types/metrics';
import { eventColor } from '@/lib/chart-utils';
import { TableCell, TableRow } from '@/components/ui/table';
import { ActionsCell, BESIDE_DATE, DateCell, Empty } from './RowParts';
import { useItemMotion } from '@/lib/item-motion';
import { Badge } from '@/components/ui/badge';
import type { HistoryColumn } from '@/lib/history-columns';
import { Fragment, type ReactNode } from 'react';

/** Fila de un evento (quimioterapia, visita…): el tipo ocupa las columnas de medidas. */
export function EventRow({
  event,
  columns,
  showActions,
  showNote,
  showLast,
  onEdit,
  onDelete,
  onViewNote,
  className = '',
}: {
  event: HealthEvent;
  columns: HistoryColumn[];
  showActions: boolean;
  showNote: boolean;
  showLast: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onViewNote: () => void;
  className?: string;
}) {
  const options = useOptions();
  const motion = useItemMotion(event.id);

  // El tipo ocupa todas las columnas de medidas, lleve el perfil las que lleve.
  const measureColumns = columns.filter((c) => c.group);
  const typeKey = (measureColumns[0] ?? columns.find((c) => c.key === 'measurementContext'))?.key;
  const cell = ({ key, group, divider }: HistoryColumn): ReactNode => {
    if (key === 'createdAt') {
      return <DateCell date={new Date(event.date || event.createdAt)} authorId={event.createdById} timeClassName="opacity-70" className="bg-[linear-gradient(color-mix(in_srgb,var(--row-event),transparent_90%),color-mix(in_srgb,var(--row-event),transparent_90%))]" />;
    }
    const border = divider ? 'border-l border-border' : undefined;
    if (key === typeKey) {
      return (
        <TableCell className={border} colSpan={Math.max(measureColumns.length, 1)}>
          <span className={`${BESIDE_DATE} inline-block`}>
            <Badge>{options.label('event', event.type)}</Badge>
          </span>
        </TableCell>
      );
    }
    return group ? null : <TableCell className={border}><Empty faint /></TableCell>;
  };

  return (
    <TableRow
      className={`transition-colors hover:opacity-90 ${motion} ${className}`}
      style={
        {
          '--row-event': eventColor(event.type),
          borderLeftColor: 'var(--row-event)',
          backgroundColor: 'color-mix(in srgb, var(--row-event), transparent 90%)',
        } as CSSProperties
      }
    >
      {columns.map((column) => (
        <Fragment key={column.key}>{cell(column)}</Fragment>
      ))}
      {showLast && (
        <ActionsCell
          notes={event.notes}
          showNote={showNote}
          onViewNote={onViewNote}
          noteClassName="text-[var(--row-event)]"
          onEdit={showActions ? onEdit : undefined}
          onDelete={showActions ? onDelete : undefined}
        />
      )}
    </TableRow>
  );
}

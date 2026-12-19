'use client';

import { useOptions } from '@/components/options-provider';
import type { CSSProperties } from 'react';
import type { HealthEvent } from '@/types/metrics';
import { eventColor } from '@/lib/chart-utils';
import { TableCell, TableRow } from '@/components/ui/table';
import { ActionsCell, DateCell, Empty, NoteCell } from './RowParts';
import { useItemMotion } from '@/lib/item-motion';

/** Fila de un evento (quimioterapia, visita…): el tipo va en la columna de tensión. */
export function EventRow({
  event,
  isColumnVisible,
  showActions,
  onEdit,
  onDelete,
  onViewNote,
  className = '',
}: {
  event: HealthEvent;
  isColumnVisible: (key: string) => boolean;
  showActions: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onViewNote: () => void;
  className?: string;
}) {
  const options = useOptions();
  const motion = useItemMotion(event.id);

  return (
    <TableRow
      className={`transition-colors hover:opacity-90 border-l-4 ${motion} ${className}`}
      style={
        {
          '--row-event': eventColor(event.type),
          borderLeftColor: 'var(--row-event)',
          backgroundColor: 'color-mix(in srgb, var(--row-event), transparent 90%)',
        } as CSSProperties
      }
    >
      {isColumnVisible('createdAt') && <DateCell date={new Date(event.date || event.createdAt)} authorId={event.createdById} timeClassName="opacity-70" />}
      {isColumnVisible('bloodPressure') && (
        <TableCell>
          <span className="text-xs text-muted-foreground bg-muted px-2 py-1 rounded-md font-medium inline-block border border-border">
            {options.label('event', event.type)}
          </span>
        </TableCell>
      )}
      {isColumnVisible('pulse') && <TableCell><Empty faint /></TableCell>}
      {isColumnVisible('spo2') && <TableCell><Empty faint /></TableCell>}
      {isColumnVisible('ca125') && <TableCell><Empty faint /></TableCell>}
      {isColumnVisible('measurementContext') && <TableCell><Empty faint /></TableCell>}
      {isColumnVisible('weight') && <TableCell className="border-l border-border"><Empty faint /></TableCell>}
      {isColumnVisible('weightLocation') && <TableCell><Empty faint /></TableCell>}
      {isColumnVisible('values') && <TableCell className="border-l border-border"><Empty faint /></TableCell>}
      {isColumnVisible('notes') && (
        <NoteCell notes={event.notes} onView={onViewNote} buttonClassName="hover:bg-[color-mix(in_srgb,var(--row-event),transparent_80%)]" iconClassName="text-[var(--row-event)]" />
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

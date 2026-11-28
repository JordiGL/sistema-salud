'use client';

import { useTranslations } from 'next-intl';
import type { HealthEvent } from '@/types/metrics';
import { TableCell, TableRow } from '@/components/ui/table';
import { ActionsCell, DateCell, Empty, NoteCell } from './RowParts';

/** Fila de un evento (quimioterapia, visita…): el tipo va en la columna de tensión. */
export function EventRow({
  event,
  isColumnVisible,
  showActions,
  onEdit,
  onDelete,
  onViewNote,
}: {
  event: HealthEvent;
  isColumnVisible: (key: string) => boolean;
  showActions: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onViewNote: () => void;
}) {
  const t = useTranslations('HealthEvents.types');

  return (
    <TableRow
      className="transition-colors hover:opacity-90 border-l-4 border-[var(--chart-event)]"
      style={{ backgroundColor: 'color-mix(in srgb, var(--chart-event), transparent 85%)' }}
    >
      {isColumnVisible('createdAt') && <DateCell date={new Date(event.date || event.createdAt)} timeClassName="opacity-70" />}
      {isColumnVisible('bloodPressure') && (
        <TableCell>
          <span className="text-xs text-muted-foreground bg-muted px-2 py-1 rounded-full font-medium inline-block border border-border">
            {t(event.type)}
          </span>
        </TableCell>
      )}
      {isColumnVisible('pulse') && <TableCell><Empty faint /></TableCell>}
      {isColumnVisible('spo2') && <TableCell><Empty faint /></TableCell>}
      {isColumnVisible('measurementContext') && <TableCell><Empty faint /></TableCell>}
      {isColumnVisible('ca125') && <TableCell className="border-l border-border"><Empty faint /></TableCell>}
      {isColumnVisible('weight') && <TableCell className="border-l border-border"><Empty faint /></TableCell>}
      {isColumnVisible('weightLocation') && <TableCell><Empty faint /></TableCell>}
      {isColumnVisible('notes') && (
        <NoteCell notes={event.notes} onView={onViewNote} buttonClassName="hover:bg-event-chemo-muted" iconClassName="text-event-chemo" />
      )}
      {showActions && (
        <ActionsCell
          onEdit={onEdit}
          onDelete={onDelete}
          editClassName="text-muted-foreground hover:bg-primary hover:text-primary-foreground hover:border-primary"
        />
      )}
    </TableRow>
  );
}

'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { MoveHorizontal } from 'lucide-react';
import { Metric, HealthEvent } from '@/types/metrics';
import { usePagedList } from '@/hooks/usePagedList';
import { EditMetricModal } from '@/components/modals/EditMetricModal';
import { EditEventModal } from '@/components/modals/EditEventModal';
import { DeleteMetricModal } from '@/components/modals/DeleteMetricModal';
import { ViewNoteModal } from '@/components/modals/ViewNoteModal';
import { Table, TableBody } from '@/components/ui/table';
import { ShowMoreButton } from './ShowMoreButton';
import { HistoryTableHeader, type SortConfig, type SortKey } from './table/HistoryTableHeader';
import { EventRow } from './table/EventRow';
import { MetricRow } from './table/MetricRow';
import type { DataChange } from '@/types/metrics';
import { useMeasures } from '@/components/measures-provider';
import { useAbility } from '@/components/profiles/use-ability';
import { isMeasure } from '@/lib/measures';

type HistoryItem = Metric | HealthEvent;

const isEvent = (item: HistoryItem): item is HealthEvent => 'type' in item && item.type !== undefined;

const itemTime = (item: HistoryItem) =>
  new Date(isEvent(item) ? item.date || item.createdAt : item.createdAt).getTime();

/** Valor por el que se ordena una fila (-1 o vacío = al final). */
function sortValue(item: HistoryItem, key: SortKey): unknown {
  if (key === 'createdAt') return itemTime(item);
  if (key === 'bloodPressure') {
    const bp = (item as Metric).bloodPressure;
    return bp ? parseInt(bp.split('/')[0]) : -1; // por la sistólica
  }
  return (item as unknown as Record<string, unknown>)[key];
}

function sortItems(items: HistoryItem[], { key, direction }: SortConfig): HistoryItem[] {
  if (key === null) return items;
  const sign = direction === 'asc' ? 1 : -1;
  return [...items].sort((a, b) => {
    const aValue = sortValue(a, key);
    const bValue = sortValue(b, key);
    // Vacíos siempre al final
    if (aValue === undefined || aValue === null || aValue === -1) return 1;
    if (bValue === undefined || bValue === null || bValue === -1) return -1;
    if ((aValue as number) < (bValue as number)) return -sign;
    if ((aValue as number) > (bValue as number)) return sign;
    return 0;
  });
}

interface HistoryTableViewProps {
  data: HistoryItem[];
  /** Sin columna de acciones (tabla bajo las gráficas). */
  readOnly?: boolean;
  onRefresh: (change?: DataChange) => void;
  embedded?: boolean;
  /** Cabecera dentro del mismo bloque que la tabla. */
  header?: ReactNode;
  visibleColumns?: string[];
}

export function HistoryTableView({ data, readOnly = false, onRefresh, embedded = false, header, visibleColumns }: HistoryTableViewProps) {
  const t = useTranslations();

  const [itemToDelete, setItemToDelete] = useState<HistoryItem | null>(null);
  const [metricToEdit, setMetricToEdit] = useState<Metric | null>(null);
  const [eventToEdit, setEventToEdit] = useState<HealthEvent | null>(null);
  const [noteToView, setNoteToView] = useState<HistoryItem | null>(null);
  const [sortConfig, setSortConfig] = useState<SortConfig>({ key: 'createdAt', direction: 'desc' });

  const measures = useMeasures();
  // Las columnas de las medidas que el perfil no lleva, nunca.
  const isColumnVisible = (key: string) => {
    const measure = key === 'weightLocation' ? 'weight' : key;
    if (isMeasure(measure) && !measures.includes(measure)) return false;
    return !visibleColumns || visibleColumns.includes(key);
  };
  // Un lector solo ve.
  const canEdit = useAbility().can('update', 'Metric');
  const showActions = !readOnly && canEdit && isColumnVisible('actions');

  const handleSort = (key: SortKey) => {
    setSortConfig((current) => ({
      key,
      direction: current.key === key && current.direction === 'desc' ? 'asc' : 'desc',
    }));
  };

  const sortedData = useMemo(() => sortItems(data, sortConfig), [data, sortConfig]);

  // Solo se dibujan los primeros registros; el resto con "Mostrar más".
  const { visible: visibleRows, remaining, showMore } = usePagedList(sortedData);

  const containerClass = embedded ? 'bg-transparent' : 'bg-card rounded-xl border-border border shadow-sm overflow-hidden';

  return (
    <>
      <div className={containerClass}>
        {header}
        <div className="md:hidden flex items-center justify-center gap-2 p-2 bg-muted/20 text-xs font-semibold text-muted-foreground border-b border-border">
          <MoveHorizontal size={14} className="animate-pulse [animation-iteration-count:3]" /> <span>{t('History.scrollHint')}</span>{' '}
          <MoveHorizontal size={14} className="animate-pulse [animation-iteration-count:3]" />
        </div>
        <Table>
          <HistoryTableHeader
            sortConfig={sortConfig}
            onSort={handleSort}
            isColumnVisible={isColumnVisible}
            showActions={showActions}
          />
          <TableBody>
            {visibleRows.map((row) =>
              isEvent(row) ? (
                <EventRow
                  key={row.id}
                  event={row}
                  isColumnVisible={isColumnVisible}
                  showActions={showActions}
                  onEdit={() => setEventToEdit(row)}
                  onDelete={() => setItemToDelete(row)}
                  onViewNote={() => setNoteToView(row)}
                />
              ) : (
                <MetricRow
                  key={row.id}
                  metric={row}
                  isColumnVisible={isColumnVisible}
                  showActions={showActions}
                  onEdit={() => setMetricToEdit(row)}
                  onDelete={() => setItemToDelete(row)}
                  onViewNote={() => setNoteToView(row)}
                />
              ),
            )}
          </TableBody>
        </Table>
        <ShowMoreButton remaining={remaining} onClick={showMore} />
      </div>

      {itemToDelete && (
        <DeleteMetricModal
          isOpen
          onClose={() => setItemToDelete(null)}
          record={itemToDelete}
          onSuccess={onRefresh}
          type={isEvent(itemToDelete) ? 'event' : 'metric'}
        />
      )}

      {metricToEdit && (
        <EditMetricModal
          isOpen
          onClose={() => setMetricToEdit(null)}
          metric={metricToEdit}
          onSuccess={onRefresh}
        />
      )}

      {noteToView && (
        <ViewNoteModal
          isOpen
          onClose={() => setNoteToView(null)}
          note={noteToView.notes || ''}
          date={new Date(isEvent(noteToView) ? noteToView.date || noteToView.createdAt : noteToView.createdAt)}
        />
      )}

      {eventToEdit && (
        <EditEventModal isOpen onClose={() => setEventToEdit(null)} event={eventToEdit} onSuccess={onRefresh} />
      )}
    </>
  );
}

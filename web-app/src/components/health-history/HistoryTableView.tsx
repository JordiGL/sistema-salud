'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { MoveHorizontal } from 'lucide-react';
import { Metric, HealthEvent } from '@/types/metrics';
import { PAGE_SIZE, usePagedList } from '@/hooks/usePagedList';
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
import { useModalTarget } from '@/hooks/useModalTarget';
import { useHiddenColumns } from '@/lib/hidden-columns';

type HistoryItem = Metric | HealthEvent;

const isEvent = (item: HistoryItem): item is HealthEvent => 'type' in item && item.type !== undefined;

/** Las filas que añade «Mostrar más» (a partir de la primera tanda) entran con un fundido. */
const moreClass = (index: number) => (index >= PAGE_SIZE ? 'animate-in fade-in duration-200' : '');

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

  const deleting = useModalTarget<HistoryItem>();
  const editingMetric = useModalTarget<Metric>();
  const editingEvent = useModalTarget<HealthEvent>();
  const viewing = useModalTarget<HistoryItem>();
  const [sortConfig, setSortConfig] = useState<SortConfig>({ key: 'createdAt', direction: 'desc' });

  const measures = useMeasures();
  const [hiddenColumns] = useHiddenColumns();
  const hasExtraValues = useMemo(
    () => data.some((item) => 'values' in item && item.values && Object.keys(item.values).length > 0),
    [data],
  );
  // Las columnas de las medidas que el perfil no lleva, nunca.
  const isColumnVisible = (key: string) => {
    const measure = key === 'weightLocation' ? 'weight' : key;
    if (isMeasure(measure) && !measures.includes(measure)) return false;
    // Una sola columna para las medidas de serie nuevas: solo si el perfil lleva alguna y hay datos.
    if (key === 'values' && !hasExtraValues) return false;
    if (!visibleColumns && hiddenColumns.includes(key)) return false;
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
        <Table aria-label={t('History.tableLabel')}>
          <HistoryTableHeader
            sortConfig={sortConfig}
            onSort={handleSort}
            isColumnVisible={isColumnVisible}
            showActions={showActions}
          />
          <TableBody>
            {visibleRows.map((row, index) =>
              isEvent(row) ? (
                <EventRow
                  key={row.id}
                  event={row}
                  isColumnVisible={isColumnVisible}
                  showActions={showActions}
                  className={moreClass(index)}
                  onEdit={() => editingEvent.show(row)}
                  onDelete={() => deleting.show(row)}
                  onViewNote={() => viewing.show(row)}
                />
              ) : (
                <MetricRow
                  key={row.id}
                  metric={row}
                  isColumnVisible={isColumnVisible}
                  showActions={showActions}
                  className={moreClass(index)}
                  onEdit={() => editingMetric.show(row)}
                  onDelete={() => deleting.show(row)}
                  onViewNote={() => viewing.show(row)}
                />
              ),
            )}
          </TableBody>
        </Table>
        <ShowMoreButton remaining={remaining} onClick={showMore} />
      </div>

      {deleting.target && (
        <DeleteMetricModal
          key={deleting.target.id}
          isOpen={deleting.isOpen}
          onClose={deleting.close}
          record={deleting.target}
          onSuccess={onRefresh}
          type={isEvent(deleting.target) ? 'event' : 'metric'}
        />
      )}

      {editingMetric.target && (
        <EditMetricModal
          key={editingMetric.target.id}
          isOpen={editingMetric.isOpen}
          onClose={editingMetric.close}
          metric={editingMetric.target}
          onSuccess={onRefresh}
        />
      )}

      {viewing.target && (
        <ViewNoteModal
          isOpen={viewing.isOpen}
          onClose={viewing.close}
          note={viewing.target.notes || ''}
          date={new Date(isEvent(viewing.target) ? viewing.target.date || viewing.target.createdAt : viewing.target.createdAt)}
        />
      )}

      {editingEvent.target && (
        <EditEventModal
          key={editingEvent.target.id}
          isOpen={editingEvent.isOpen}
          onClose={editingEvent.close}
          event={editingEvent.target}
          onSuccess={onRefresh}
        />
      )}
    </>
  );
}

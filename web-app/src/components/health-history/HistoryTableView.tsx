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
import { StickyScrollbar } from './StickyScrollbar';
import { HistoryTableHeader, type SortConfig, type SortKey } from './table/HistoryTableHeader';
import { EventRow } from './table/EventRow';
import { MetricRow } from './table/MetricRow';
import type { DataChange } from '@/types/metrics';
import { useMeasures } from '@/components/measures-provider';
import { useAbility } from '@/components/profiles/use-ability';
import { columnSortValue, foldColumns, visibleHistoryColumns } from '@/lib/history-columns';
import { useCustomMeasures } from '@/components/custom-measures-provider';
import { useModalTarget } from '@/hooks/useModalTarget';
import { useHiddenColumns } from '@/lib/hidden-columns';
import { useOpenGroups } from '@/lib/open-groups';
import type { MeasureGroup } from '@/lib/custom-measures';

type HistoryItem = Metric | HealthEvent;

const isEvent = (item: HistoryItem): item is HealthEvent => 'type' in item && item.type !== undefined;

/** Las filas que añade «Mostrar más» (a partir de la primera tanda) entran con un fundido. */
const moreClass = (index: number) => (index >= PAGE_SIZE ? 'animate-in fade-in duration-200' : '');

const itemTime = (item: HistoryItem) =>
  new Date(isEvent(item) ? item.date || item.createdAt : item.createdAt).getTime();

/** Valor por el que se ordena una fila (-1 o vacío = al final). */
function sortValue(item: HistoryItem, key: SortKey): number | string | undefined {
  return key === 'createdAt' ? itemTime(item) : columnSortValue(item, key);
}

function sortItems(items: HistoryItem[], { key, direction }: SortConfig): HistoryItem[] {
  if (key === null) return items;
  const sign = direction === 'asc' ? 1 : -1;
  return [...items].sort((a, b) => {
    const aValue = sortValue(a, key);
    const bValue = sortValue(b, key);
    // Vacíos siempre al final
    if (aValue === undefined) return bValue === undefined ? 0 : 1;
    if (bValue === undefined) return -1;
    if (aValue < bValue) return -sign;
    if (aValue > bValue) return sign;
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
  /** Todos los registros cargados, si `data` llega filtrado: deciden qué columnas salen. */
  allData?: HistoryItem[];
}

export function HistoryTableView({ data, readOnly = false, onRefresh, embedded = false, header, visibleColumns, allData }: HistoryTableViewProps) {
  const t = useTranslations();

  const deleting = useModalTarget<HistoryItem>();
  const editingMetric = useModalTarget<Metric>();
  const editingEvent = useModalTarget<HealthEvent>();
  const viewing = useModalTarget<HistoryItem>();
  const [sortConfig, setSortConfig] = useState<SortConfig>({ key: 'createdAt', direction: 'desc' });

  const measures = useMeasures();
  const [hiddenColumns] = useHiddenColumns();
  const { custom } = useCustomMeasures();
  const all = visibleHistoryColumns({ measures, custom, data: allData ?? data, hidden: hiddenColumns, only: visibleColumns });
  // Bajo una gráfica son pocas columnas: sin grupos.
  const [openGroups, setOpenGroups] = useOpenGroups();
  const { columns: shown, groups, open } = visibleColumns ? { columns: all, groups: [], open: [] } : foldColumns(all, openGroups);
  // La nota no es una columna aparte: va con los botones, al final.
  const showNote = shown.some((c) => c.key === 'notes');
  const columns = shown.filter((c) => c.key !== 'notes');
  const toggleGroup = (id: MeasureGroup) => {
    const closing = open.includes(id);
    setOpenGroups(closing ? open.filter((g) => g !== id) : [...open, id]);
    // Sin la columna a la vista, no se sabría por qué la tabla está en ese orden.
    if (closing && groups.find((g) => g.id === id)?.columns.some((c) => c.key === sortConfig.key)) {
      setSortConfig({ key: 'createdAt', direction: 'desc' });
    }
  };
  // Un lector solo ve.
  const canEdit = useAbility().can('update', 'Metric');
  const showActions = !readOnly && canEdit && (visibleColumns ? visibleColumns.includes('actions') : !hiddenColumns.includes('actions'));

  const handleSort = (key: SortKey) => {
    setSortConfig((current) => ({
      key,
      direction: current.key === key && current.direction === 'desc' ? 'asc' : 'desc',
    }));
  };

  const sortedData = useMemo(() => sortItems(data, sortConfig), [data, sortConfig]);

  // Solo se dibujan los primeros registros; el resto con "Mostrar más".
  const { visible: visibleRows, remaining, showMore } = usePagedList(sortedData);

  const containerClass = embedded ? 'bg-transparent' : 'bg-card rounded-xl border-border border shadow-sm overflow-clip';

  return (
    <>
      <div className={containerClass}>
        {header}
        <div className="md:hidden flex items-center justify-center gap-2 p-2 bg-muted/20 text-xs font-semibold text-muted-foreground border-b border-border">
          <MoveHorizontal size={14} className="animate-pulse [animation-iteration-count:3]" /> <span>{t('History.scrollHint')}</span>{' '}
          <MoveHorizontal size={14} className="animate-pulse [animation-iteration-count:3]" />
        </div>
        <StickyScrollbar>
          <Table aria-label={t('History.tableLabel')}>
            <HistoryTableHeader
              sortConfig={sortConfig}
              onSort={handleSort}
              columns={columns}
              groups={groups}
              onToggleGroup={toggleGroup}
              showActions={showActions}
              showLast={showActions || showNote}
            />
            <TableBody>
              {visibleRows.map((row, index) =>
                isEvent(row) ? (
                  <EventRow
                    key={row.id}
                    event={row}
                    columns={columns}
                    showActions={showActions}
                    showNote={showNote}
                    showLast={showActions || showNote}
                    className={moreClass(index)}
                    onEdit={() => editingEvent.show(row)}
                    onDelete={() => deleting.show(row)}
                    onViewNote={() => viewing.show(row)}
                  />
                ) : (
                  <MetricRow
                    key={row.id}
                    metric={row}
                    columns={columns}
                    showActions={showActions}
                    showNote={showNote}
                    showLast={showActions || showNote}
                    className={moreClass(index)}
                    onEdit={() => editingMetric.show(row)}
                    onDelete={() => deleting.show(row)}
                    onViewNote={() => viewing.show(row)}
                  />
                ),
              )}
            </TableBody>
          </Table>
        </StickyScrollbar>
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

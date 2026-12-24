'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { ArrowUpDown } from 'lucide-react';
import { TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { summarized, type ColumnGroup, type HistoryColumn } from '@/lib/history-columns';
import type { MeasureGroup } from '@/lib/custom-measures';
import { GroupToggle } from './GroupToggles';
import { STICKY_HEAD } from './RowParts';
import { useMeasureName } from '@/hooks/useMeasureName';

/** La clave de una columna ordenable. */
export type SortKey = string;
export interface SortConfig {
  key: SortKey | null;
  direction: 'asc' | 'desc';
}

function SortIcon({ active }: { active: boolean }) {
  return (
    <ArrowUpDown
      size={14}
      className={`ml-1 transition-all ${active ? 'text-primary opacity-100' : 'text-muted-foreground/50 opacity-0 group-hover:opacity-50'}`}
    />
  );
}

export function HistoryTableHeader({
  sortConfig,
  onSort,
  columns,
  groups,
  onToggleGroup,
  showActions,
  showLast,
  count,
}: {
  sortConfig: SortConfig;
  onSort: (key: SortKey) => void;
  columns: HistoryColumn[];
  /** Los botones sobre la cabecera. */
  groups: ColumnGroup[];
  onToggleGroup: (id: MeasureGroup) => void;
  showActions: boolean;
  /** Hay última columna (nota o acciones). */
  showLast: boolean;
  /** Contador de registros, solo en el móvil y en la celda de la fecha. */
  count?: ReactNode;
}) {
  const t = useTranslations('History.cols');
  const measureName = useMeasureName();
  const th = useTranslations('History');
  // Con grupos, lo que no es de ninguno (fecha, contexto, botones) ocupa las dos filas.
  const grouped = groups.length > 0;
  const rowSpan = grouped ? 2 : undefined;
  const firstGrouped = columns.findIndex((c) => c.group);

  const head = ({ key, label, measure, unit, sortable, divider, headClass, group, summary }: HistoryColumn) => {
    const span = group ? undefined : rowSpan;
    // Con las dos filas, el nombre queda abajo, a la altura de los demás.
    const className = `${headClass}${divider ? ' border-l' : ''}${span ? ' align-bottom' : ''}`;
    const bottom = span ? 'h-12' : '';
    const sticky = key === 'createdAt' ? `${STICKY_HEAD} hover:!bg-muted` : 'hover:bg-muted/50';
    if (summary) {
      return (
        <TableHead key={key} className={className}>
          <span className="flex flex-col whitespace-nowrap">
            <span>{th('groupMeasures', { count: summarized(summary).length })}</span>
            <span className="text-[11px] font-normal text-muted-foreground">{th('groupFolded')}</span>
          </span>
        </TableHead>
      );
    }
    const title = (
      <span className="flex flex-col">
        <span>{label ? t(label) : measureName(measure!)}</span>
        {unit && <span className="text-[11px] font-normal normal-case text-muted-foreground">{unit}</span>}
      </span>
    );
    if (!sortable) {
      return (
        <TableHead key={key} rowSpan={span} className={className}>
          <div className={`flex items-center ${bottom}`}>{title}</div>
        </TableHead>
      );
    }
    return (
      <TableHead
        key={key}
        rowSpan={span}
        className={`${className} cursor-pointer transition-colors group select-none ${sticky}`}
        onClick={() => onSort(key)}
        aria-sort={sortConfig.key === key ? (sortConfig.direction === 'asc' ? 'ascending' : 'descending') : undefined}
      >
        {key === 'createdAt' && count && <div className="mb-2 sm:hidden">{count}</div>}
        <div className={`flex items-center ${bottom}`}>
          {title}
          <SortIcon active={sortConfig.key === key} />
        </div>
      </TableHead>
    );
  };

  const last = showLast && (
    <TableHead rowSpan={rowSpan} className="w-px border-l">
      <span className="sr-only">{th(showActions ? 'cols.actions' : 'cols.note')}</span>
    </TableHead>
  );

  return (
    <TableHeader>
      {grouped ? (
        <>
          <TableRow>
            {columns.filter((c, i) => !c.group && i < firstGrouped).map(head)}
            {groups.map((group) => (
              <TableHead key={group.id} colSpan={group.open ? group.columns.length : 1} className="border-l p-0">
                <GroupToggle group={group} onToggle={onToggleGroup} />
              </TableHead>
            ))}
            {columns.filter((c, i) => !c.group && i > firstGrouped).map(head)}
            {last}
          </TableRow>
          <TableRow>{columns.filter((c) => c.group).map(head)}</TableRow>
        </>
      ) : (
        <TableRow>
          {columns.map(head)}
          {last}
        </TableRow>
      )}
    </TableHeader>
  );
}

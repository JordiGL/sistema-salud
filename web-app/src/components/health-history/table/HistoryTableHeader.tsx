'use client';

import { useTranslations } from 'next-intl';
import { ArrowUpDown } from 'lucide-react';
import type { Metric } from '@/types/metrics';
import { TableHead, TableHeader, TableRow } from '@/components/ui/table';

export type SortKey = keyof Metric;
export interface SortConfig {
  key: SortKey | null;
  direction: 'asc' | 'desc';
}

/** Columnas ordenables, en el orden en que se muestran. */
const SORTABLE_COLUMNS: { key: SortKey; label: string; className: string }[] = [
  { key: 'createdAt', label: 'date', className: 'min-w-[100px]' },
  { key: 'bloodPressure', label: 'bp', className: 'min-w-[100px]' },
  { key: 'pulse', label: 'pulse', className: 'min-w-[60px]' },
  { key: 'spo2', label: 'spo2', className: 'min-w-[50px]' },
  { key: 'measurementContext', label: 'context', className: 'min-w-[100px]' },
  { key: 'ca125', label: 'ca125', className: 'min-w-[70px] border-l' },
  { key: 'weight', label: 'weight', className: 'min-w-[90px] border-l' },
  { key: 'weightLocation', label: 'site', className: 'min-w-[120px]' },
];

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
  isColumnVisible,
  showActions,
}: {
  sortConfig: SortConfig;
  onSort: (key: SortKey) => void;
  isColumnVisible: (key: string) => boolean;
  showActions: boolean;
}) {
  const t = useTranslations('History.cols');

  return (
    <TableHeader>
      <TableRow>
        {SORTABLE_COLUMNS.filter(({ key }) => isColumnVisible(key)).map(({ key, label, className }) => (
          <TableHead
            key={key}
            className={`${className} cursor-pointer hover:bg-muted/50 transition-colors group select-none`}
            onClick={() => onSort(key)}
            aria-sort={sortConfig.key === key ? (sortConfig.direction === 'asc' ? 'ascending' : 'descending') : undefined}
          >
            <div className="flex items-center">
              {t(label)}
              <SortIcon active={sortConfig.key === key} />
            </div>
          </TableHead>
        ))}
        {isColumnVisible('notes') && <TableHead className="min-w-[50px] border-l">{t('note')}</TableHead>}
        {showActions && <TableHead className="min-w-[70px] border-l text-right">{t('actions')}</TableHead>}
      </TableRow>
    </TableHeader>
  );
}

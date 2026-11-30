'use client';

import { useTranslations } from 'next-intl';
import { Search } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  type HistoryFilters,
  type HistoryKind,
  type HistoryPeriod,
} from '@/lib/history-filter';

const PERIODS: HistoryPeriod[] = ['all', '7d', '30d', '90d'];
const KINDS: HistoryKind[] = ['all', 'bloodPressure', 'pulse', 'spo2', 'weight', 'ca125', 'events'];

const triggerClass = 'h-9 w-auto min-w-[170px] shrink-0 gap-2 whitespace-nowrap [&>span]:line-clamp-none text-xs font-medium border-border bg-muted/40 hover:bg-muted';

export function HistoryFiltersBar({
  filters,
  onChange,
}: {
  filters: HistoryFilters;
  onChange: (filters: HistoryFilters) => void;
}) {
  const t = useTranslations('HistoryFilters');
  const set = (patch: Partial<HistoryFilters>) => onChange({ ...filters, ...patch });

  return (
    <div className="p-3 border-b border-border flex flex-wrap md:flex-nowrap items-center gap-2">
      <div className="relative flex-1 min-w-0 basis-full md:basis-auto">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={filters.search}
          onChange={(e) => set({ search: e.target.value })}
          placeholder={t('search')}
          aria-label={t('search')}
          className="w-full h-9 pl-8 pr-3 rounded-md border border-border bg-background text-sm outline-none focus:ring-1 focus:ring-ring"
        />
      </div>

      <Select value={filters.period} onValueChange={(v) => set({ period: v as HistoryPeriod })}>
        <SelectTrigger className={triggerClass} aria-label={t('period')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {PERIODS.map((p) => (
            <SelectItem key={p} value={p}>{t(`periods.${p}`)}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={filters.kind} onValueChange={(v) => set({ kind: v as HistoryKind })}>
        <SelectTrigger className={triggerClass} aria-label={t('kind')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {KINDS.map((k) => (
            <SelectItem key={k} value={k}>{t(`kinds.${k}`)}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      <button
        type="button"
        aria-pressed={filters.onlyOutOfRange}
        onClick={() => set({ onlyOutOfRange: !filters.onlyOutOfRange })}
        className={`inline-flex shrink-0 whitespace-nowrap items-center h-9 px-3 rounded-md border text-xs font-medium transition-colors ${
          filters.onlyOutOfRange
            ? 'border-primary bg-primary text-primary-foreground hover:bg-primary/90'
            : 'border-border bg-muted/40 hover:bg-muted'
        }`}
      >
        {t('onlyOutOfRange')}
      </button>
    </div>
  );
}

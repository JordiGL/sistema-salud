'use client';

import { useTranslations } from 'next-intl';
import { Search } from 'lucide-react';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  type HistoryFilters,
  type HistoryKind,
  type HistoryPeriod,
} from '@/lib/history-filter';
import { useOptions } from '@/components/options-provider';
import { useMeasures } from '@/components/measures-provider';
import { useCustomMeasures } from '@/components/custom-measures-provider';
import { isProfileMeasure } from '@/lib/measures';
import { RETIRED_EVENT_TYPES } from '@/lib/options';
import { groupOf } from '@/lib/custom-measures';
import { GROUP_ORDER } from '@/lib/history-columns';
import { isExtraMeasure, EXTRA_KEYS } from '@/lib/extra-measures';

const PERIODS: HistoryPeriod[] = ['all', '7d', '30d', '90d'];
const KINDS: HistoryKind[] = ['all', 'bloodPressure', 'pulse', 'spo2', 'ca125', 'weight', ...EXTRA_KEYS, 'events'];

const triggerClass = 'h-9 w-auto min-w-[170px] grow xl:grow-0 shrink-0 gap-2 whitespace-nowrap [&>span]:line-clamp-none text-xs font-medium border-border bg-muted/40 hover:bg-muted';

export function HistoryFiltersBar({
  filters,
  onChange,
}: {
  filters: HistoryFilters;
  onChange: (filters: HistoryFilters) => void;
}) {
  const t = useTranslations('HistoryFilters');
  const tExtra = useTranslations('ExtraMeasures');
  const tGroup = useTranslations('OptionLists.measures.groups');
  const options = useOptions();
  const measures = useMeasures();
  const { custom } = useCustomMeasures();
  // Las propias activas, y las archivadas con registros no hacen falta: salen en «Todo».
  const kinds: HistoryKind[] = [
    ...KINDS.filter((k) => !isProfileMeasure(k) || measures.includes(k)).filter((k) => k !== 'events'),
    ...custom.filter((m) => !m.archived && measures.includes(m.key)).map((m) => m.key),
    'events',
  ];
  const kindLabel = (k: HistoryKind) => custom.find((m) => m.key === k)?.name ?? (isExtraMeasure(k) ? tExtra(k) : t(`kinds.${k}`));
  const set = (patch: Partial<HistoryFilters>) => onChange({ ...filters, ...patch });
  // Un tipo de evento se elige aquí mismo: «events:<tipo>» es «Eventos» filtrado por ese tipo.
  const kindValue = filters.kind === 'events' && filters.eventType !== 'all' ? `events:${filters.eventType}` : filters.kind;
  const chooseKind = (v: string) => {
    // Los tipos propios son «custom:<id>»: solo se corta el «events:» del principio.
    if (v.startsWith('events:')) set({ kind: 'events', eventType: v.slice('events:'.length) });
    else set({ kind: v as HistoryKind, eventType: 'all' });
  };

  return (
    <div className="p-3 border-b border-border flex flex-wrap xl:flex-nowrap items-center gap-2">
      <div className="relative flex-1 min-w-0 basis-full xl:basis-auto">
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

      <Select value={kindValue} onValueChange={chooseKind}>
        <SelectTrigger className={triggerClass} aria-label={t('kind')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{kindLabel('all')}</SelectItem>
          {/* Con muchas medidas, agrupadas como en el menú. */}
          {GROUP_ORDER.map((group) => {
            const inGroup = kinds.filter((k) => k !== 'all' && k !== 'events' && groupOf(k, custom) === group);
            return (
              inGroup.length > 0 && (
                <SelectGroup key={group}>
                  <SelectLabel className="pl-2 pt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{tGroup(group)}</SelectLabel>
                  {inGroup.map((k) => (
                    <SelectItem key={k} value={k}>{kindLabel(k)}</SelectItem>
                  ))}
                </SelectGroup>
              )
            );
          })}
          <SelectSeparator />
          <SelectGroup>
            <SelectLabel className="pl-2 pt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{kindLabel('events')}</SelectLabel>
            <SelectItem value="events">{t('allEventTypes')}</SelectItem>
            {options.choices('event', 'all').filter((o) => !RETIRED_EVENT_TYPES.includes(o.key)).map((o) => (
              <SelectItem key={o.key} value={`events:${o.key}`}>{o.label}</SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>

      {/* El contexto es de las mediciones: con eventos no hay nada que elegir aquí. */}
      {filters.kind !== 'events' && (
        <Select value={filters.context} onValueChange={(v) => set({ context: v })}>
          <SelectTrigger className={triggerClass} aria-label={t('context')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('allContexts')}</SelectItem>
            {options.choices('context', 'all').map((o) => (
              <SelectItem key={o.key} value={o.key}>{o.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      <button
        type="button"
        aria-pressed={filters.onlyOutOfRange}
        onClick={() => set({ onlyOutOfRange: !filters.onlyOutOfRange })}
        className={`inline-flex grow xl:grow-0 justify-center shrink-0 whitespace-nowrap items-center h-9 px-3 rounded-md border text-xs font-medium transition-colors ${
          filters.onlyOutOfRange
            ? 'border-primary bg-primary text-primary-foreground hover:bg-primary-hover'
            : 'border-border bg-muted/40 hover:bg-muted'
        }`}
      >
        {t('onlyOutOfRange')}
      </button>
    </div>
  );
}

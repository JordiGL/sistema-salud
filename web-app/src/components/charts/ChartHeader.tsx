'use client';

import { useTranslations } from 'next-intl';
import { CardHeader } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ChartFilters, ContextSelect, TimeOfDayTabs, type ChartOption, type PanelFilters } from './ChartFilters';
import { SEGMENT_TRIGGER } from './segment';
import type { DateRange } from './chart-types';

const PERIODS: { value: DateRange; labelKey: string }[] = [
  { value: '7d', labelKey: '7days' },
  { value: '15d', labelKey: '15days' },
  { value: '30d', labelKey: '30days' },
  { value: 'all', labelKey: 'all' },
];

/** Cabecera de la gráfica: el periodo siempre a la vista; los demás filtros, mientras quepan. */
export function ChartHeader({
  byContext,
  renderFilterValue,
  filters,
  options,
}: {
  byContext: boolean;
  renderFilterValue: (value: string) => string;
  filters: PanelFilters & { dateRange: DateRange; setDateRange: (value: DateRange) => void };
  options: ChartOption[];
}) {
  const tFilter = useTranslations('Filters');

  return (
    <CardHeader className="p-4 sm:p-6">
      <div className="@container/chart flex items-center gap-2">
        <Tabs value={filters.dateRange} onValueChange={v => filters.setDateRange(v as DateRange)} className="min-w-0 flex-1 sm:flex-none">
          <TabsList className="h-10 w-full rounded-xl bg-muted p-1 sm:w-auto">
            {PERIODS.map(({ value, labelKey }) => (
              <TabsTrigger key={value} value={value} className={`${SEGMENT_TRIGGER} h-8 flex-1 px-1 sm:flex-none sm:px-5`}>
                {tFilter(labelKey)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <TimeOfDayTabs filters={filters} className="hidden w-40 shrink-0 @min-[38rem]/chart:block" />
        <ContextSelect
          filters={filters}
          byContext={byContext}
          renderFilterValue={renderFilterValue}
          className="hidden w-auto min-w-[11rem] shrink-0 @min-[48rem]/chart:flex"
        />
        <div className="ml-auto">
          <ChartFilters filters={filters} byContext={byContext} renderFilterValue={renderFilterValue} options={options} />
        </div>
      </div>
    </CardHeader>
  );
}

'use client';

import { useTranslations } from 'next-intl';
import { CardHeader } from '@/components/ui/card';
import { Segmented } from '@/components/ui/segmented';
import { ChartFilters, ContextSelect, TimeOfDayTabs, type ChartEventType, type ChartOption, type PanelFilters } from './ChartFilters';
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
  eventTypes,
  hours,
}: {
  byContext: boolean;
  renderFilterValue: (value: string) => string;
  filters: PanelFilters & { dateRange: DateRange; setDateRange: (value: DateRange) => void };
  options: ChartOption[];
  eventTypes?: ChartEventType[];
  /** «Evolución · Por horas», si la medida lo ofrece. */
  hours?: { value: boolean; onChange: (value: boolean) => void };
}) {
  const tFilter = useTranslations('Filters');
  const t = useTranslations('Charts');

  return (
    <CardHeader className="p-4 sm:p-6">
      <div className="@container/chart">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          label={tFilter('period')}
          value={filters.dateRange}
          onChange={filters.setDateRange}
          className="min-w-0 flex-1 rounded-xl sm:flex-none"
          optionClassName="px-1 text-[11px] sm:px-5"
          options={PERIODS.map(({ value, labelKey }) => ({ value, label: tFilter(labelKey) }))}
        />
        {/* En su propia fila hasta que cabe todo en una. */}
        {hours && (
          <Segmented
            label={t('view')}
            value={hours.value ? 'hours' : 'time'}
            onChange={value => hours.onChange(value === 'hours')}
            className="order-last w-full rounded-xl sm:w-56 @min-[66rem]/chart:order-none"
            optionClassName="px-1 text-[11px]"
            options={[{ value: 'time', label: t('overTime') }, { value: 'hours', label: t('byHour') }]}
          />
        )}
        <TimeOfDayTabs filters={filters} className="hidden w-40 shrink-0 @min-[38rem]/chart:block" />
        <ContextSelect
          filters={filters}
          byContext={byContext}
          renderFilterValue={renderFilterValue}
          className="hidden w-auto min-w-[11rem] shrink-0 @min-[48rem]/chart:flex"
        />
        <div className="ml-auto">
          <ChartFilters filters={filters} byContext={byContext} renderFilterValue={renderFilterValue} options={options} eventTypes={eventTypes} />
        </div>
      </div>
      </div>
    </CardHeader>
  );
}

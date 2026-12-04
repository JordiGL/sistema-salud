'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Search } from 'lucide-react';
import type { Metric } from '@/types/metrics';
import { ExportButtons } from '@/components/health-history/ExportButtons';
import { CardHeader } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { ChartOptions, type ChartOption } from './ChartOptions';
import type { DateRange, TimeOfDay } from './chart-types';

const TAB_TRIGGER =
  'text-[11px] font-medium h-7 rounded-lg data-[state=active]:bg-segment data-[state=active]:text-foreground data-[state=active]:shadow-sm flex-1 lg:flex-none';

/** Cabecera de la gráfica: exportar, los filtros (tras la lupa) y las opciones (tras el engranaje). */
export function ChartHeader({
  exportData,
  exportName,
  byContext,
  renderFilterValue,
  filters,
  options,
}: {
  exportData: Metric[];
  exportName: string;
  byContext: boolean;
  renderFilterValue: (value: string) => string;
  filters: {
    dateRange: DateRange;
    setDateRange: (value: DateRange) => void;
    timeOfDay: TimeOfDay;
    setTimeOfDay: (value: TimeOfDay) => void;
    filterValue: string;
    setFilterValue: (value: string) => void;
    filterOptions: string[];
  };
  /** Opciones del engranaje; sin ninguna, no se muestra. */
  options: ChartOption[];
}) {
  const tFilter = useTranslations('Filters');
  const tHistory = useTranslations('History');
  const [open, setOpen] = useState(false);
  const allLabel = tFilter(byContext ? 'allContexts' : 'allLocations');

  // Al ocultar los filtros, la gráfica vuelve a mostrarlo todo.
  const toggle = () => {
    if (open) {
      filters.setDateRange('all');
      filters.setTimeOfDay('24h');
      filters.setFilterValue('all');
    }
    setOpen(!open);
  };

  return (
    <CardHeader data-chart-header className="p-4 sm:p-6">
      {/* Exportar a la izquierda; la lupa y el engranaje a la derecha. Los filtros
          van junto a la lupa en pantallas grandes y apilados y a todo el ancho en las estrechas. */}
      <div className="flex flex-wrap items-center gap-2">
        <ExportButtons metrics={exportData} events={[]} fileName={exportName} backupName={exportName} className="mr-auto max-sm:[&_svg]:hidden" />

      {open && (
        <div className="order-last flex w-full flex-col gap-2 lg:order-none lg:w-auto lg:flex-row lg:flex-wrap lg:items-center animate-in fade-in slide-in-from-top-1 duration-200">
          <Tabs value={filters.dateRange} onValueChange={v => filters.setDateRange(v as DateRange)} className="shrink-0">
            <TabsList className="bg-muted h-9 w-full p-1 rounded-xl lg:w-auto">
              <TabsTrigger value="7d" className={TAB_TRIGGER}>{tFilter('7days')}</TabsTrigger>
              <TabsTrigger value="30d" className={TAB_TRIGGER}>{tFilter('30days')}</TabsTrigger>
              <TabsTrigger value="all" className={TAB_TRIGGER}>{tFilter('all')}</TabsTrigger>
            </TabsList>
          </Tabs>

          <Tabs value={filters.timeOfDay} onValueChange={v => filters.setTimeOfDay(v as TimeOfDay)} className="shrink-0">
            <TabsList className="bg-muted h-9 w-full p-1 rounded-xl lg:w-auto">
              <TabsTrigger value="24h" className={`${TAB_TRIGGER} uppercase`}>{tFilter('24h')}</TabsTrigger>
              <TabsTrigger value="am" className={`${TAB_TRIGGER} uppercase`}>{tFilter('am')}</TabsTrigger>
              <TabsTrigger value="pm" className={`${TAB_TRIGGER} uppercase`}>{tFilter('pm')}</TabsTrigger>
            </TabsList>
          </Tabs>

          <Select value={filters.filterValue} onValueChange={filters.setFilterValue}>
            <SelectTrigger
              aria-label={tFilter(byContext ? 'contexts' : 'location')}
              className="h-9 w-full lg:w-auto lg:min-w-[170px] gap-2 whitespace-nowrap text-xs font-medium border-border bg-background"
            >
              <SelectValue placeholder={allLabel} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{allLabel}</SelectItem>
              {filters.filterOptions.map(option => (
                <SelectItem key={option} value={option}>{renderFilterValue(option)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
        {/* Juntos: en móvil, sin los iconos de exportar, caben en la misma línea. */}
        <div className="flex shrink-0 gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={toggle}
            aria-pressed={open}
            aria-label={tHistory('filters')}
            title={tHistory('filters')}
            className={`h-10 w-10 shrink-0 rounded-lg border border-border transition-all ${open ? 'bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'}`}
          >
            <Search size={16} />
          </Button>
          {options.length > 0 && <ChartOptions options={options} />}
        </div>
      </div>
    </CardHeader>
  );
}

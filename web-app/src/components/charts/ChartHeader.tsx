'use client';

import { useLocale, useTranslations } from 'next-intl';
import { FileSpreadsheet, FileCode } from 'lucide-react';
import type { Metric } from '@/types/metrics';
import { downloadCSV, downloadXML } from '@/lib/export-utils';
import { CardHeader } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import type { DateRange, TimeOfDay } from './chart-types';

const TAB_TRIGGER =
  'text-[11px] h-7 rounded-lg data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm';
const EXPORT_BUTTON = 'gap-1.5 text-xs font-bold text-muted-foreground bg-card border-border hover:bg-muted hover:text-foreground';

/** Cabecera de la gráfica: exportar y filtros (fechas, franja horaria, contexto o lugar). */
export function ChartHeader({
  exportData,
  exportName,
  byContext,
  renderFilterValue,
  filters,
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
}) {
  const t = useTranslations();
  const tFilter = useTranslations('Filters');
  const locale = useLocale();

  return (
    <CardHeader className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 p-6">
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={() => downloadCSV(exportData, exportName, t, locale)} className={EXPORT_BUTTON}>
          <FileSpreadsheet size={14} /> <span>CSV</span>
        </Button>
        <Button variant="outline" size="sm" onClick={() => downloadXML(exportData, exportName, t, locale)} className={EXPORT_BUTTON}>
          <FileCode size={14} /> <span>XML</span>
        </Button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center overflow-x-auto pb-1 sm:pb-0">
        <Tabs value={filters.dateRange} onValueChange={v => filters.setDateRange(v as DateRange)} className="shrink-0">
          <TabsList className="bg-muted h-9 p-1 rounded-xl">
            <TabsTrigger value="7d" className={TAB_TRIGGER}>{tFilter('7days')}</TabsTrigger>
            <TabsTrigger value="30d" className={TAB_TRIGGER}>{tFilter('30days')}</TabsTrigger>
            <TabsTrigger value="all" className={TAB_TRIGGER}>{tFilter('all')}</TabsTrigger>
          </TabsList>
        </Tabs>

        <Tabs value={filters.timeOfDay} onValueChange={v => filters.setTimeOfDay(v as TimeOfDay)} className="shrink-0">
          <TabsList className="bg-muted h-9 p-1 rounded-xl">
            <TabsTrigger value="24h" className={`${TAB_TRIGGER} uppercase`}>{tFilter('24h')}</TabsTrigger>
            <TabsTrigger value="am" className={`${TAB_TRIGGER} uppercase`}>{tFilter('am')}</TabsTrigger>
            <TabsTrigger value="pm" className={`${TAB_TRIGGER} uppercase`}>{tFilter('pm')}</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="hidden sm:block w-px h-6 bg-border mx-1"></div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider hidden md:inline">
            {tFilter(byContext ? 'contexts' : 'location')}
          </span>
          <Select value={filters.filterValue} onValueChange={filters.setFilterValue}>
            <SelectTrigger className="h-9 min-w-[100px] text-xs font-bold border-border bg-muted/40 hover:bg-muted focus:ring-slate-200">
              <SelectValue placeholder={tFilter('allContexts')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{tFilter('allContexts')}</SelectItem>
              {filters.filterOptions.map(option => (
                <SelectItem key={option} value={option}>{renderFilterValue(option)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </CardHeader>
  );
}

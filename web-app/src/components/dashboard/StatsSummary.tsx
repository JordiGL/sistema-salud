import { keepCase } from '@/lib/keep-case';
import { useTranslations } from 'next-intl';
import { calculateStats } from '@/lib/stats';
import { ArrowDown, ArrowUp, Activity, Clock } from 'lucide-react';
import { Card, CardContent } from "@/components/ui/card";

interface StatsSummaryProps {
  data: number[];
  colorClass?: string;
  bgClass?: string;
  unit?: string;
  label?: string;
  legendDotColor?: string;
  legendDotClassName?: string;
  showAvg?: boolean;
  /** Los datos deben venir ordenados por fecha: el último es el más reciente. */
  showLast?: boolean;
  avgDecimals?: number;
}

export function StatsSummary({ data, colorClass, unit = '', label, legendDotColor, legendDotClassName, showAvg = true, showLast = false, avgDecimals }: StatsSummaryProps) {
  const t = useTranslations('Charts.stats');
  const stats = calculateStats(data, avgDecimals);

  if (!stats) return null;

  return (
    <div className={`flex flex-col gap-2`}>
      {/* TÍTULO CON LEYENDA INTEGRADA */}
      {label && (
        <div className="flex items-center gap-2 mb-1">
          {/* Si pasamos un color, mostramos el punto */}
          {(legendDotColor || legendDotClassName) && (
            <span
              className={`w-3 h-3 rounded-full shadow-sm border border-background ${legendDotClassName || ''}`}
              style={legendDotColor ? { backgroundColor: legendDotColor } : undefined}
            />
          )}
          <span className="text-xs font-bold uppercase text-muted-foreground tracking-wider">
            {keepCase(label)}
          </span>
        </div>
      )}

      {/* TARJETAS DE ESTADÍSTICAS (Layout Flex) */}
      <div className={showLast ? 'grid grid-cols-2 sm:grid-cols-4 gap-2 md:gap-4' : 'flex gap-2 md:gap-4'}>
        {/* Targeta MIN */}
        <Card className="flex-1 min-w-0 border-border shadow-sm rounded-xl">
          <CardContent className="p-2 sm:p-3 flex flex-col items-center justify-center">
            <span className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1">
              <ArrowDown size={12} className={colorClass} /> {t('min')}
            </span>
            <span className={`text-xl font-bold`}>
              {stats.min}<span className="text-xs text-muted-foreground ml-0.5">{unit}</span>
            </span>
          </CardContent>
        </Card>

        {/* Targeta MAX */}
        <Card className="flex-1 min-w-0 border-border shadow-sm rounded-xl">
          <CardContent className="p-2 sm:p-3 flex flex-col items-center justify-center">
            <span className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1">
              <ArrowUp size={12} className={colorClass} /> {t('max')}
            </span>
            <span className={`text-xl font-bold`}>
              {stats.max}<span className="text-xs text-muted-foreground ml-0.5">{unit}</span>
            </span>
          </CardContent>
        </Card>

        {/* Targeta AVG - Conditionally rendered */}
        {showAvg && (
          <Card className="flex-1 min-w-0 border-border shadow-sm rounded-xl">
            <CardContent className="p-2 sm:p-3 flex flex-col items-center justify-center">
              <span className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1">
                <Activity size={12} className={colorClass} /> {t('avg')}
              </span>
              <span className={`text-xl font-bold`}>
                {stats.avg}<span className="text-xs text-muted-foreground ml-0.5">{unit}</span>
              </span>
            </CardContent>
          </Card>
        )}

        {showLast && (
          <Card className="flex-1 min-w-0 border-border shadow-sm rounded-xl">
            <CardContent className="p-2 sm:p-3 flex flex-col items-center justify-center">
              <span className="text-[10px] font-bold text-muted-foreground uppercase flex items-center gap-1">
                <Clock size={12} className={colorClass} /> {t('last')}
              </span>
              <span className={`text-xl font-bold`}>
                {data[data.length - 1]}<span className="text-xs text-muted-foreground ml-0.5">{unit}</span>
              </span>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
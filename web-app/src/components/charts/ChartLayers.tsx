import type { ChartPlot } from './chart-data';
import type { MetricChartConfig } from './chart-types';
import { DenseDots, SegmentLine } from './chart-parts';
import { LabValues } from './LabValues';
import { PressureBars } from './PressureBars';
import { RangeBars } from './RangeBars';

/** La forma de la medida, la misma en la app y en el informe. Va dentro del LineChart, que le da las escalas. */
export function ChartLayers({ plot: { mode, data, clock }, config: { series, band } }: { plot: ChartPlot; config: MetricChartConfig }) {
  if (mode === 'pressure') return <PressureBars data={data} series={series} />;
  if (mode === 'band') return <RangeBars data={data} markLow={band === 'low'} />;
  return (
    <>
      {/* Con muchos registros, los puntos se dibujan de una vez y, encima, la tendencia. */}
      {mode === 'dense' && series.map(s => <DenseDots key={`dots-${s.key}`} data={data} seriesKey={s.key} color={s.color} />)}
      {/* Por horas no hay tendencia: los puntos son de días distintos. */}
      {mode === 'dense' && !clock && series.map(s => (
        <SegmentLine key={`trend-${s.key}`} className="trend-line" data={data} dataKey={`${s.key}_trend`} segmentKey="trendSegment" stroke={s.color} strokeWidth={2.5} />
      ))}
      {mode !== 'dense' && series.map(s => <SegmentLine key={`line-${s.key}`} className="metric-line" data={data} dataKey={s.key} stroke={s.color} strokeWidth={mode === 'lab' ? 2 : 3} />)}
      {mode === 'lab' && <LabValues data={data} series={series[0]} />}
    </>
  );
}

import { useActiveTooltipDataPoints, useIsTooltipActive, usePlotArea, useXAxisScale, useYAxisScale, ZIndexLayer } from 'recharts';
import { spreadApart } from '@/lib/chart-utils';
import type { ChartPoint, ChartSeries } from './chart-types';
import { DOTS_LAYER, renderDot } from './chart-parts';

/** Sitio que necesita cada barra para que no se pise con la de al lado. */
const ROOMY_PX = 14;
const COMPACT_PX = 6.5;

/**
 * Tensión: una barra por medición, de la diastólica (punto hueco) a la sistólica (lleno), para ver
 * qué dos números van juntos. Las tomas seguidas se separan un poco y así se ven todas.
 */
export function PressureBars({ data, series: [high, low] }: { data: ChartPoint[]; series: ChartSeries[] }) {
  const plot = usePlotArea();
  const x = useXAxisScale();
  const y = useYAxisScale();
  const active = useActiveTooltipDataPoints<ChartPoint>();
  const isActive = useIsTooltipActive();
  if (!plot || !x || !y) return null;

  const roomy = plot.width / data.length >= ROOMY_PX;
  const positions = spreadApart(data.map(p => Number(x(p.timestamp))), roomy ? ROOMY_PX : COMPACT_PX, plot.x, plot.x + plot.width);
  const selected = isActive ? active?.[0]?.id : undefined;
  const ends = [{ series: high, hollow: false }, { series: low, hollow: true }];

  const bars = data.map((point, i) => {
    const cx = positions[i];
    const values = ends.map(({ series }) => point[series.key]).filter((v): v is number => typeof v === 'number');
    const on = selected !== undefined && point.id === selected;
    return {
      key: point.id ?? i,
      bar: (
        <g key={point.id ?? i}>
          {/* El registro señalado se marca sobre su barra, que puede no estar en su hora exacta. */}
          {on && <rect className="pressure-selected" x={cx - (roomy ? 9 : 6)} y={plot.y} width={roomy ? 18 : 12} height={plot.height} rx={4} fill="var(--muted-strong)" />}
          {values.length === 2 && (
            <line className="pressure-bar" x1={cx} x2={cx} y1={Number(y(values[0]))} y2={Number(y(values[1]))} stroke="var(--chart-diastolic)" strokeOpacity={0.55} strokeWidth={roomy ? 6 : 3} />
          )}
        </g>
      ),
      dots: ends.map(({ series, hollow }) => {
        const value = point[series.key];
        return typeof value === 'number'
          ? renderDot({ cx, cy: Number(y(value)), payload: point }, series.key, series.color, on, false, { hollow, small: !roomy })
          : null;
      }),
    };
  });

  return (
    <>
      <g pointerEvents="none">{bars.map(b => b.bar)}</g>
      <ZIndexLayer zIndex={DOTS_LAYER}>
        <g className="pressure-dots" pointerEvents="none">{bars.map(b => <g key={b.key}>{b.dots}</g>)}</g>
      </ZIndexLayer>
    </>
  );
}

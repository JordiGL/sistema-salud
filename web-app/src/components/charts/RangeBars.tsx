import { usePlotArea, useXAxisScale, useYAxisScale, ZIndexLayer } from 'recharts';
import type { ChartPoint } from './chart-types';
import { DOTS_LAYER, renderDot } from './chart-parts';

/**
 * Pulso y oxígeno con muchas mediciones: una barra por día (u hora, o semana) del mínimo al máximo,
 * con la media marcada. El más alto y el más bajo llevan su forma si están fuera de límites; los
 * demás se cuentan al señalarla. Un tramo con una sola medición es un punto.
 */
export function RangeBars({ data, markLow }: {
  data: ChartPoint[];
  /** Marca siempre el mínimo, aunque esté dentro de límites. */
  markLow: boolean;
}) {
  const plot = usePlotArea();
  const x = useXAxisScale();
  const y = useYAxisScale();
  if (!plot || !x || !y) return null;

  const bars = data.flatMap(({ id, timestamp, band }) => {
    if (!band) return [];
    const slot = Math.abs(Number(x(band.end)) - Number(x(band.start)));
    const width = Math.min(18, Math.max(2.5, slot * 0.75));
    return [{ id, band, width, cx: Number(x(timestamp)), top: Number(y(band.max)), bottom: Number(y(band.min)), middle: Number(y(band.avg)) }];
  });
  const small = bars.length > 0 && bars[0].width < 10;
  const dot = (id: string, cx: number, cy: number, status?: string) =>
    renderDot({ cx, cy, payload: { id, timestamp: 0, value_status: status } }, 'value', 'var(--chart-systolic)', false, false, { small });
  const isOut = (status?: string) => status === 'warning' || status === 'danger';

  return (
    <>
      <g pointerEvents="none">
        {bars.filter(b => b.band.count > 1).map(({ id, width, cx, top, bottom, middle }) => (
          <g key={id} className="range-bar">
            <rect x={cx - width / 2} y={top} width={width} height={Math.max(3, bottom - top)} rx={Math.min(3, width / 3)} fill="var(--chart-diastolic)" opacity={0.5} />
            <rect x={cx - width / 2} y={middle - 1.5} width={width} height={3} fill="var(--chart-systolic)" />
          </g>
        ))}
      </g>
      <ZIndexLayer zIndex={DOTS_LAYER}>
        <g className="range-marks" pointerEvents="none">
          {bars.map(({ id, band, cx, top, bottom }) => (
            <g key={id}>
              {band.count > 1 && isOut(band.maxStatus) && dot(`${id}-max`, cx, top, band.maxStatus)}
              {(band.count === 1 || markLow || isOut(band.minStatus)) && dot(`${id}-min`, cx, bottom, band.minStatus)}
            </g>
          ))}
        </g>
      </ZIndexLayer>
    </>
  );
}

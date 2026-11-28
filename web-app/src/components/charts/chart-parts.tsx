// Piezas pequeñas de la gráfica: etiquetas del eje X y puntos.
import type { ChartPoint } from './chart-types';

interface XAxisTickProps {
  x?: number;
  y?: number;
  payload?: { value: number };
  hideTime: boolean;
  locale: string;
}

/** Fecha (y hora si caben) bajo cada marca del eje X. */
export function XAxisTick({ x, y, payload, hideTime, locale }: XAxisTickProps) {
  if (!payload) return null;
  const date = new Date(payload.value);
  return (
    <g transform={`translate(${x},${y})`}>
      <text x={0} y={18} textAnchor="middle" fill="#6b7280" fontSize={10} fontFamily="sans-serif">
        <tspan x="0" dy="0">{date.toLocaleDateString(locale, { day: '2-digit', month: '2-digit' })}</tspan>
        {!hideTime && (
          <tspan x="0" dy="14">{date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}</tspan>
        )}
      </text>
    </g>
  );
}

export interface DotProps {
  cx?: number;
  cy?: number;
  payload?: ChartPoint;
}

/** Punto de un registro (círculo) o de un evento (cuadrado). */
export function renderDot({ cx = 0, cy = 0, payload }: DotProps, color: string, active: boolean) {
  if (!payload) return <g />;
  const key = `${active ? 'active' : 'dot'}-${payload.isEvent ? 'ev' : 'reg'}-${payload.id}-${color}`;
  if (payload.isEvent) {
    const size = active ? 10 : 6;
    return (
      <rect
        key={key}
        x={cx - size / 2}
        y={cy - size / 2}
        width={size}
        height={size}
        fill="var(--chart-event)"
        {...(active ? { stroke: '#fff', strokeWidth: 2 } : {})}
      />
    );
  }
  return <circle key={key} cx={cx} cy={cy} r={active ? 6 : 4} fill={color} stroke="#fff" strokeWidth={2} />;
}

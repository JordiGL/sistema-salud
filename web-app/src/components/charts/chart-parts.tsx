// Piezas pequeñas de la gráfica: etiquetas del eje X y puntos.
import { eventColor } from '@/lib/chart-utils';
import type { ChartPoint } from './chart-types';
import { APP_TIME_ZONE } from '@/config/time';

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
      <text x={0} y={18} textAnchor="middle" fill="var(--muted-foreground)" fontSize={10} fontFamily="sans-serif">
        <tspan x="0" dy="0">{date.toLocaleDateString(locale, { timeZone: APP_TIME_ZONE, day: '2-digit', month: '2-digit' })}</tspan>
        {!hideTime && (
          <tspan x="0" dy="14">{date.toLocaleTimeString(locale, { timeZone: APP_TIME_ZONE, hour: '2-digit', minute: '2-digit' })}</tspan>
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
export function renderDot({ cx = 0, cy = 0, payload }: DotProps, color: string, active: boolean, dense = false) {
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
        fill={eventColor(payload.type)}
        {...(active ? { stroke: 'var(--card)', strokeWidth: 2 } : {})}
      />
    );
  }
  // Con muchos puntos solo se dibuja la línea (el punto sigue saliendo al tocar).
  if (dense && !active) return <g key={key} />;
  return <circle key={key} cx={cx} cy={cy} r={active ? 6 : 4} fill={color} stroke="var(--card)" strokeWidth={2} />;
}

// Piezas pequeñas de la gráfica: etiquetas del eje X y puntos.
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

/** Color de aviso o de alerta, el mismo que en la tabla. */
export const levelColor = (level: 'warning' | 'danger') => (level === 'danger' ? 'var(--metric-alert)' : 'var(--metric-warning)');

/**
 * Punto de un registro. Fuera de límites cambia de color y de forma (triángulo = aviso,
 * rombo = alerta), para no depender solo del color.
 */
export function renderDot({ cx = 0, cy = 0, payload }: DotProps, seriesKey: string, color: string, active: boolean, dense = false) {
  if (!payload) return <g />;
  const key = `${active ? 'active' : 'dot'}-${payload.id}-${seriesKey}`;
  const status = payload[`${seriesKey}_status`];
  if (status === 'warning' || status === 'danger') {
    // Se dibujan también con muchos puntos: son los que importa encontrar.
    const r = (dense ? 4 : 6) + (active ? 2 : 0);
    const path = status === 'danger'
      ? `M${cx} ${cy - r}L${cx + r} ${cy}L${cx} ${cy + r}L${cx - r} ${cy}Z`
      : `M${cx} ${cy - r}L${cx + r} ${cy + r * 0.8}L${cx - r} ${cy + r * 0.8}Z`;
    return <path key={key} data-status={status} d={path} fill={levelColor(status)} stroke="var(--card)" strokeWidth={dense ? 1 : 1.5} />;
  }
  // Con muchos puntos solo se dibuja la línea (el punto sigue saliendo al tocar).
  if (dense && !active) return <g key={key} />;
  return <circle key={key} cx={cx} cy={cy} r={active ? 6 : 4} fill={color} stroke="var(--card)" strokeWidth={2} />;
}

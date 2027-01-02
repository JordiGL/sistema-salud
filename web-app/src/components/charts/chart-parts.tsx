// Piezas pequeñas de la gráfica: etiquetas del eje X y puntos.
import { usePlotArea, useXAxisScale, useYAxisScale } from 'recharts';
import type { ChartPoint } from './chart-types';
import { APP_TIME_ZONE } from '@/config/time';
import type { Range } from '@/types/thresholds';

interface XAxisTickProps {
  x?: number;
  y?: number;
  payload?: { value: number };
  unit: 'month' | 'day' | 'time' | 'clock';
  /** La primera marca de meses y cada enero llevan el año. */
  first?: boolean;
  locale: string;
}

/** Fecha bajo cada marca del eje X: mes, día o, en un solo día, la hora. Con `clock`, la hora del día. */
export function XAxisTick({ x, y, payload, unit, first, locale }: XAxisTickProps) {
  if (!payload) return null;
  if (unit === 'clock') return <text x={x} y={Number(y) + 18} textAnchor="middle" fill="var(--muted-foreground)" fontSize={11} fontFamily="sans-serif">{payload.value} h</text>;
  const date = new Date(payload.value);
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { timeZone: APP_TIME_ZONE, ...options }).format(date).replace(/\./g, '');
  const label = unit === 'time'
    ? format({ hour: '2-digit', minute: '2-digit' })
    : unit === 'day' ? format({ day: 'numeric', month: 'short' }) : format({ month: 'short' });
  const year = unit === 'month' && (first || date.getUTCMonth() === 0) ? format({ year: 'numeric' }) : null;
  return (
    <g transform={`translate(${x},${y})`}>
      <text x={0} y={18} textAnchor="middle" fill="var(--muted-foreground)" fontSize={11} fontFamily="sans-serif">
        <tspan x="0" dy="0">{label}</tspan>
        {year && <tspan x="0" dy="14" fontSize={10}>{year}</tspan>}
      </text>
    </g>
  );
}

/** La capa de los puntos en Recharts: por encima de las rayas de los límites. */
export const DOTS_LAYER = 600;

export interface DotProps {
  cx?: number;
  cy?: number;
  payload?: ChartPoint;
}

/** Color de aviso o de alerta, el mismo que en la tabla. */
export const levelColor = (level: 'warning' | 'danger') => (level === 'danger' ? 'var(--metric-alert)' : 'var(--metric-warning)');

/**
 * Punto de un registro. Fuera de límites cambia de color y de forma (triángulo = aviso,
 * rombo = alerta), para no depender solo del color. Con muchos registros (`dense`) los que
 * están dentro de límites quedan como puntos tenues junto a la línea de tendencia.
 * `hollow` lo deja hueco, y `small` lo encoge donde hay poco sitio.
 */
export function renderDot({ cx = 0, cy = 0, payload }: DotProps, seriesKey: string, color: string, active: boolean, dense = false, { hollow = false, small = false } = {}) {
  if (!payload) return <g />;
  const key = `${active ? 'active' : 'dot'}-${payload.id}-${seriesKey}`;
  const status = payload[`${seriesKey}_status`];
  if (status === 'warning' || status === 'danger') {
    // Se dibujan también con muchos puntos: son los que importa encontrar.
    const r = (dense ? 4 : small ? 5 : 6) + (active ? 2 : 0);
    const path = status === 'danger'
      ? `M${cx} ${cy - r}L${cx + r} ${cy}L${cx} ${cy + r}L${cx - r} ${cy}Z`
      : `M${cx} ${cy - r}L${cx + r} ${cy + r * 0.8}L${cx - r} ${cy + r * 0.8}Z`;
    return <path key={key} data-status={status} d={path} fill={levelColor(status)} stroke="var(--card)" strokeWidth={dense ? 1 : 1.5} />;
  }
  if (dense && !active) return <circle key={key} cx={cx} cy={cy} r={2} fill={color} opacity={0.45} />;
  const r = (small ? 3.5 : 4) + (active ? 2 : 0);
  if (hollow) return <circle key={key} cx={cx} cy={cy} r={r - 0.5} fill="var(--card)" stroke={color} strokeWidth={2} />;
  return <circle key={key} cx={cx} cy={cy} r={r} fill={color} stroke="var(--card)" strokeWidth={2} />;
}

/**
 * Puntos de una serie con muchos registros, en una sola capa: los normales en un único trazo
 * (miles de elementos sueltos hacen lenta la gráfica en móvil) y los de aviso y alerta aparte,
 * con su forma. Va dentro del LineChart, que le da las escalas.
 */
export function DenseDots({ data, seriesKey, color }: { data: ChartPoint[]; seriesKey: string; color: string }) {
  const x = useXAxisScale();
  const y = useYAxisScale();
  if (!x || !y) return null;
  let normal = '';
  const marks = [];
  for (const point of data) {
    const value = point[seriesKey];
    if (typeof value !== 'number') continue;
    const cx = Number(x(point.timestamp));
    const cy = Number(y(value));
    const status = point[`${seriesKey}_status`];
    if (status === 'warning' || status === 'danger') marks.push(renderDot({ cx, cy, payload: point }, seriesKey, color, false, true));
    else normal += `M${cx - 2} ${cy}a2 2 0 1 0 4 0a2 2 0 1 0 -4 0`;
  }
  return (
    <g className="dense-dots" pointerEvents="none">
      <path d={normal} fill={color} opacity={0.45} />
      {marks}
    </g>
  );
}

/** Franja de los valores dentro de los límites, detrás de todo lo demás. */
export function LimitZone({ zone }: { zone: Range }) {
  const plot = usePlotArea();
  const y = useYAxisScale();
  if (!plot || !y) return null;
  const inside = (v: number) => Math.min(plot.y + plot.height, Math.max(plot.y, v));
  const top = zone.max === null ? plot.y : inside(Number(y(zone.max)));
  const bottom = zone.min === null ? plot.y + plot.height : inside(Number(y(zone.min)));
  if (bottom <= top) return null;
  return <rect className="limit-zone" x={plot.x} y={top} width={plot.width} height={bottom - top} fill={ZONE_COLOR} pointerEvents="none" />;
}

/** Gris del tema, sin tapar las líneas de la escala: el color se reserva para avisos y eventos. */
export const ZONE_COLOR = 'color-mix(in srgb, var(--muted-foreground) 16%, transparent)';

/**
 * Línea de una serie, recta de una medición a la siguiente (una curva inventaría valores) y cortada
 * entre tramos. La dibuja esta capa porque un `Line` de Recharts une todos los puntos.
 */
export function SegmentLine({ data, dataKey, segmentKey = 'segment', stroke, strokeWidth, strokeDasharray, className, endLabel = false }: {
  data: ChartPoint[];
  dataKey: string;
  segmentKey?: 'segment' | 'trendSegment';
  stroke: string;
  strokeWidth: number;
  strokeDasharray?: string;
  className?: string;
  /** Escribe el último valor a la derecha de su final, como los límites. */
  endLabel?: boolean;
}) {
  const x = useXAxisScale();
  const y = useYAxisScale();
  if (!x || !y) return null;
  let d = '';
  let previous: number | undefined;
  let end: { x: number; y: number; value: number } | null = null;
  for (const point of data) {
    const value = point[dataKey];
    if (typeof value !== 'number') continue;
    end = { x: Number(x(point.timestamp)), y: Number(y(value)), value };
    d += `${previous !== undefined && point[segmentKey] === previous ? 'L' : 'M'}${end.x} ${end.y}`;
    previous = point[segmentKey] ?? 0;
  }
  return (
    <g className={className} pointerEvents="none">
      <path d={d} fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeDasharray={strokeDasharray} strokeLinejoin="round" />
      {endLabel && end && <text x={end.x + 5} y={end.y + 3} fontSize={10} fontWeight={700} fill={stroke}>{end.value.toFixed(1)}</text>}
    </g>
  );
}

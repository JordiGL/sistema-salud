import { useLocale } from 'next-intl';
import { usePlotArea, useXAxisScale, useYAxisScale, ZIndexLayer } from 'recharts';
import type { ChartPoint, ChartSeries } from './chart-types';
import { DOTS_LAYER } from './chart-parts';
import { placeLabels } from './label-layout';

/** El número de cada análisis junto a su punto, mientras quepa: así no hace falta tocarlo. */
export function LabValues({ data, series }: { data: ChartPoint[]; series: ChartSeries }) {
  const locale = useLocale();
  const plot = usePlotArea();
  const x = useXAxisScale();
  const y = useYAxisScale();
  if (!plot || !x || !y) return null;

  const dots = data.flatMap(point => {
    const value = point[series.key];
    return typeof value === 'number'
      ? [{ x: Number(x(point.timestamp)), y: Number(y(value)), text: value.toLocaleString(locale) }]
      : [];
  });
  return (
    <ZIndexLayer zIndex={DOTS_LAYER}>
      <g className="lab-values" pointerEvents="none">
        {placeLabels(dots, plot).map(label => (
          <text key={`${label.x}-${label.text}`} x={label.x} y={label.y} textAnchor={label.anchor} fontSize={13} fontWeight={700} fill="var(--foreground)">
            {label.text}
          </text>
        ))}
      </g>
    </ZIndexLayer>
  );
}

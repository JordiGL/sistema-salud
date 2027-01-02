import { describe, expect, it } from 'vitest';
import { placeLabels } from './label-layout';

const area = { x: 60, y: 10, width: 300, height: 340 };
const dot = (x: number, y: number, text = '24') => ({ x, y, text });

describe('números junto a los puntos', () => {
  it('con sitio salen todos y dentro de la gráfica', () => {
    const labels = placeLabels([dot(80, 40, '58'), dot(150, 130, '41'), dot(220, 210, '27'), dot(340, 250, '22')], area);
    expect(labels.map(l => l.text).sort()).toEqual(['22', '27', '41', '58']);
    for (const { x, y } of labels) {
      expect(x).toBeGreaterThanOrEqual(area.x);
      expect(y).toBeLessThanOrEqual(area.y + area.height);
    }
  });

  it('sin sitio para todos, quedan el último y los extremos, y ninguno pisa a otro', () => {
    const dots = Array.from({ length: 60 }, (_, i) => dot(62 + i * 5, 180 + (i % 2) * 20, '100'));
    dots[20].y = 60;
    const labels = placeLabels(dots, area);
    expect(labels.length).toBeLessThan(60);
    expect(labels.some(l => Math.abs(l.x - dots[20].x) < 12 && l.y < 80)).toBe(true);
    for (const [i, a] of labels.entries()) for (const b of labels.slice(i + 1)) expect(Math.abs(a.x - b.x) > 10 || Math.abs(a.y - b.y) > 10).toBe(true);
  });

  it('sin puntos no hay números', () => expect(placeLabels([], area)).toEqual([]));
});

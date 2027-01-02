/** Dónde va el número de cada punto de una línea, sin pisar otros números, otros puntos ni salirse. */

interface Dot {
  x: number;
  y: number;
  text: string;
}
interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface PlacedLabel {
  x: number;
  /** Línea base del texto. */
  y: number;
  text: string;
  anchor: 'start' | 'middle' | 'end';
}
interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const CHAR_PX = 7.6;
const TEXT_PX = 13;
/** Del centro del punto al texto. */
const GAP_PX = 10;
const DOT_PX = 6;

const overlap = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** Si el tramo de línea pasa por la caja (se mira punto a punto: son tramos cortos). */
function crosses(box: Box, from: Dot, to: Dot): boolean {
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 3);
  for (let i = 0; i <= steps; i++) {
    const x = from.x + ((to.x - from.x) * i) / (steps || 1);
    const y = from.y + ((to.y - from.y) * i) / (steps || 1);
    if (x > box.left && x < box.right && y > box.top && y < box.bottom) return true;
  }
  return false;
}

/** De más a menos importante: el último, el más alto, el más bajo, el primero y los demás. */
function byImportance(dots: Dot[]): number[] {
  const order = dots.map((_, i) => i);
  const top = order.reduce((a, b) => (dots[b].y < dots[a].y ? b : a), 0);
  const bottom = order.reduce((a, b) => (dots[b].y > dots[a].y ? b : a), 0);
  return [...new Set([dots.length - 1, top, bottom, 0, ...order.reverse()])];
}

export function placeLabels(dots: Dot[], area: Area): PlacedLabel[] {
  if (dots.length === 0) return [];
  const placed: { label: PlacedLabel; box: Box }[] = [];
  const marks = dots.map(d => ({ left: d.x - DOT_PX, right: d.x + DOT_PX, top: d.y - DOT_PX, bottom: d.y + DOT_PX }));

  for (const i of byImportance(dots)) {
    const { x, y, text } = dots[i];
    const width = text.length * CHAR_PX;
    const above = y - GAP_PX;
    const below = y + GAP_PX + TEXT_PX * 0.75;
    const options: PlacedLabel[] = [
      { x, y: above, text, anchor: 'middle' },
      { x, y: below, text, anchor: 'middle' },
      { x: x + GAP_PX - 2, y: above + 3, text, anchor: 'start' },
      { x: x - GAP_PX + 2, y: above + 3, text, anchor: 'end' },
      { x: x + GAP_PX - 2, y: below - 3, text, anchor: 'start' },
      { x: x - GAP_PX + 2, y: below - 3, text, anchor: 'end' },
    ];
    for (const label of options) {
      const left = label.anchor === 'start' ? label.x : label.anchor === 'end' ? label.x - width : label.x - width / 2;
      const box = { left, right: left + width, top: label.y - TEXT_PX * 0.8, bottom: label.y + 2 };
      const inside = box.left >= area.x && box.right <= area.x + area.width + 4 && box.top >= area.y - 8 && box.bottom <= area.y + area.height;
      if (!inside || marks.some((mark, j) => j !== i && overlap(box, mark)) || placed.some(p => overlap(box, p.box))) continue;
      if (dots.some((dot, j) => j > 0 && crosses(box, dots[j - 1], dot))) continue;
      placed.push({ label, box });
      break;
    }
  }
  return placed.map(p => p.label);
}

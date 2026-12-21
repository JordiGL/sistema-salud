/** Un trozo de texto y dónde está. La `y` crece hacia arriba, como en el PDF. */
export interface Word {
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
}

/** Una línea de la página, con sus trozos de izquierda a derecha. */
export type Row = Word[];

/**
 * Un PDF no guarda líneas ni tablas, solo textos en un sitio. En una misma línea, el nombre y el
 * resultado pueden estar uno o dos puntos más arriba o más abajo: se juntan los que casi coinciden.
 */
const SAME_LINE = 4;

export function toRows(words: readonly Word[]): Row[] {
  const sorted = [...words].sort((a, b) => a.page - b.page || b.y - a.y || a.x - b.x);
  const rows: Row[] = [];
  let first: Word | undefined;
  for (const word of sorted) {
    // Se compara con el primero de la línea, no con el anterior: si no, dos líneas muy juntas se unirían.
    if (first && word.page === first.page && first.y - word.y <= SAME_LINE) {
      rows[rows.length - 1].push(word);
    } else {
      rows.push([word]);
      first = word;
    }
  }
  return rows.map((row) => row.sort((a, b) => a.x - b.x));
}

export const rowText = (row: Row) => row.map((word) => word.text).join(' ').replace(/\s+/g, ' ').trim();

/** Junta los trozos separados solo por un espacio: «Resultat», «/» y «Resultado» son una celda. */
export function toCells(row: Row): Word[] {
  const cells: Word[] = [];
  for (const word of row) {
    const last = cells[cells.length - 1];
    if (last && word.x - (last.x + last.width) < Math.max(last.height, word.height) * 0.8) {
      last.text = `${last.text} ${word.text}`;
      last.width = word.x + word.width - last.x;
    } else {
      cells.push({ ...word });
    }
  }
  return cells;
}

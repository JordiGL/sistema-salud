import { rowText, toCells, toRows, type Row, type Word } from './rows';

/** Por qué no hay que fiarse de un resultado sin mirarlo. */
export type Doubt =
  /** «1.234»: puede ser mil o uno coma dos. */
  | 'separator'
  /** El laboratorio lo marca fuera de rango y lo leído está dentro, o al revés. */
  | 'range-mismatch';

export interface LabResult {
  /** Apartado del informe: «HEMATOLOGIA». */
  section: string;
  /** De qué es la muestra, si el informe lo dice aparte: «Sang», «Orina». */
  sample: string;
  /** Código LOINC de la prueba, si lo trae: identifica la medida en cualquier laboratorio. */
  code: string | null;
  name: string;
  /** El número, o null si no lo hay o no es exacto («<5», «Negatiu», «-»). */
  value: number | null;
  /** El resultado tal como sale. */
  raw: string;
  unit: string;
  range: { min: number | null; max: number | null };
  /** El laboratorio lo señala como fuera de rango. */
  flagged: boolean;
  doubts: Doubt[];
  /** La línea entera, para compararla al repasar. */
  line: string;
}

export interface LabReport {
  /** Cuándo se tomó la muestra (`2026-01-31T08:15`, o solo el día), o null si no sale o hay varios días. */
  sampledAt: string | null;
  /** Cuándo llegó al laboratorio. Hay informes que dejan la de la muestra en blanco. */
  receivedAt: string | null;
  /** La del informe. Puede ser de días después: solo se enseña, para orientar. */
  reportedAt: string | null;
  /** Todas las distintas que se han encontrado. */
  sampleDates: string[];
  /** De quién es, para comprobar que se guarda en su perfil. Solo se enseña: no se guarda. */
  patient: string | null;
  results: LabResult[];
  /** Líneas dentro de las tablas que no son una prueba. Solo cuántas: pueden llevar datos personales. */
  ignoredLines: number;
}

type ColumnKind = 'name' | 'result' | 'unit' | 'range' | 'previous' | 'other';
interface Column {
  kind: ColumnKind;
  x: number;
  /** Cuánto puede empezar su contenido a la izquierda de la cabecera. */
  slack: number;
}

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// El orden importa: «Resultat anterior» no es el resultado.
const HEADERS: [ColumnKind, RegExp][] = [
  ['previous', /anterior|previ|historic/],
  ['result', /^result/],
  ['unit', /^(unitat|unidad)/],
  ['range', /^(rang|valors? (de )?ref|valor(es)? (de )?ref|referencia)/],
];

const MIN_SLACK = 8;
const MAX_SLACK = 20;

/** Las columnas, si la línea es la cabecera de una tabla de resultados. */
function readHeader(row: Row): Column[] | null {
  const cells = toCells(row);
  const columns = cells.map(({ x, text }, index): Column => {
    const kind = HEADERS.find(([, pattern]) => pattern.test(plain(text)))?.[0];
    const before = cells[index - 1];
    // En las columnas centradas, lo ancho sale por los lados: hasta la mitad del hueco, sin pasarse.
    const slack = before ? Math.max(MIN_SLACK, Math.min(MAX_SLACK, (x - before.x - before.width) / 2)) : MAX_SLACK;
    return { x, slack, kind: kind ?? (index === 0 ? 'name' : 'other') };
  });
  // Hay informes que no ponen título a la columna de los nombres.
  if (columns[0].kind === 'result') columns.unshift({ kind: 'name', x: 0, slack: 0 });
  const has = (kind: ColumnKind) => columns.filter((column) => column.kind === kind).length === 1;
  return has('name') && has('result') && (has('unit') || has('range')) ? columns : null;
}

/**
 * Un mínimo ancho («31.5») puede empezar tan a la izquierda que caiga en la columna de antes, y del
 * rango solo quedaría «- 34.5». Si está pegado al guion es suyo, salvo que sea el resultado anterior.
 */
function rescueMinimum(row: Row, kinds: ColumnKind[]) {
  const at = kinds.indexOf('range');
  if (at < 1 || kinds[at - 1] === 'previous') return;
  const [before, first] = [row[at - 1], row[at]];
  const touching = first.x - before.x - before.width < 2 * Math.max(before.height, first.height);
  const split = /^[-–]/.test(first.text) || /[-–]$/.test(before.text);
  if (touching && split && /^[([]?\s*\d[\d.,]*\s*[-–]?$/.test(before.text)) kinds[at - 1] = 'range';
}

function splitByColumn(row: Row, columns: Column[]): Record<ColumnKind, string> {
  const texts: Record<ColumnKind, string[]> = { name: [], result: [], unit: [], range: [], previous: [], other: [] };
  const kinds = row.map((word) => (columns.findLast(({ x, slack }) => word.x >= x - slack) ?? columns[0]).kind);
  rescueMinimum(row, kinds);
  row.forEach((word, i) => texts[kinds[i]].push(word.text));
  const join = (kind: ColumnKind) => texts[kind].join(' ').replace(/\s+/g, ' ').trim();
  return { name: join('name'), result: join('result'), unit: join('unit'), range: join('range'), previous: join('previous'), other: join('other') };
}

/**
 * Lee un número escrito con coma o con punto. En un mismo informe conviven los dos: el resultado
 * «12.50» y su rango «12,00 - 18,00». Con tres cifras detrás no se sabe si es decimal o miles.
 */
export function parseNumber(text: string): { value: number; ambiguous: boolean } | null {
  const clean = text.replace(/\s/g, '');
  if (!/^[+-]?\d+([.,]\d+)*$/.test(clean)) return null;
  const marks: string[] = clean.match(/[.,]/g) ?? [];
  if (!marks.length) return { value: Number(clean), ambiguous: false };

  const last = marks[marks.length - 1];
  const decimals = clean.length - clean.lastIndexOf(last) - 1;
  if (marks.length === 1) {
    const ambiguous = decimals === 3 && /^[+-]?[1-9]\d{0,2}[.,]/.test(clean);
    return { value: Number(clean.replace(',', '.')), ambiguous };
  }
  const [thousands] = marks as [string];
  // Todos iguales («1.234.567»): miles. Si el último cambia («1.234,5»), ese es el decimal.
  const [whole, fraction] = last === thousands ? [clean, ''] : [clean.slice(0, clean.lastIndexOf(last)), clean.slice(-decimals)];
  const groups = whole.split(thousands);
  if (!/^[+-]?\d{1,3}$/.test(groups[0]) || !groups.slice(1).every((group) => /^\d{3}$/.test(group))) return null;
  return { value: Number(`${groups.join('')}.${fraction || 0}`), ambiguous: false };
}

function parseRange(text: string): LabResult['range'] {
  const clean = text.replace(/[()[\]]/g, ' ').trim();
  const number = String.raw`\d+(?:[.,]\d+)*`;
  const value = (part: string) => parseNumber(part)?.value ?? null;
  const both = clean.match(new RegExp(`^(${number})\\s*(?:-|–|a)\\s*(${number})$`));
  if (both) return { min: value(both[1]), max: value(both[2]) };
  const one = clean.match(new RegExp(`^([<>≤≥])\\s*=?\\s*(${number})$`));
  if (one) return '<≤'.includes(one[1]) ? { min: null, max: value(one[2]) } : { min: value(one[2]), max: null };
  return { min: null, max: null };
}

// Las flechas del laboratorio. Según la letra del PDF llegan como flechas, como símbolos sin
// nombre o como letras sueltas (en Wingdings, «é» es una flecha hacia arriba).
const FLAG = /[\u2190-\u21FF\u2B00-\u2BFF\uE000-\uF8FF*]+|(?:^|\s)[éêñò]{1,2}(?=\s|$)|(?:^|\s)[HL](?=\s|$)/gu;

function takeFlag(text: string) {
  const rest = text.replace(FLAG, ' ').replace(/\s+/g, ' ').trim();
  return { rest, flagged: rest !== text };
}

/** Una unidad de laboratorio, no una palabra cualquiera: «mg/dL», «%», «U.I.», «fL». */
const UNIT = /[%/]|^(u\.?i\.?|u|mm|fl|pg|mg|g|kg|s|seg|ratio)$/i;

/** El código LOINC al final del nombre: «HEMOGLOBINA (718-7)». */
const CODE = /\s*\((\d{1,7}-\d)\)\s*$/;
/** Con un nombre largo, el código cae solo en la línea de abajo. */
const LONE_CODE = /^\((\d{1,7}-\d)\)$/;
/** Sin código, la muestra al final también dice que es una prueba: «Hemoglobina-Sang». */
const SPECIMEN_SUFFIX = /-\s*(sang|sangre|serum|suero|plasma|orina)$/;
/** Una marca en una letra que no se conoce, separada del número: «â 10.9». */
const UNKNOWN_FLAG = /^[^\d\s<>≤≥+-]{1,2}\s+(?=\d)/;

function readResult(row: Row, columns: Column[], section: string, sample: string, codeBelow?: string): LabResult | null {
  const cells = splitByColumn(row, columns);
  const code = cells.name.match(CODE)?.[1] ?? codeBelow ?? null;
  const unit = takeFlag(cells.unit);
  const known = takeFlag(cells.result);
  const rest = known.rest.replace(UNKNOWN_FLAG, '');
  const result = { rest, flagged: known.flagged || rest !== known.rest };
  const number = parseNumber(result.rest);
  const range = parseRange(cells.range);
  // Entre los resultados caen también notas, firmas y, al cambiar de página, los datos de la
  // persona. Sin código, solo vale lo que tiene de verdad forma de resultado.
  const looksLikeResult = /^[<>≤≥]?\s*\d/.test(result.rest) && (range.min !== null || range.max !== null || UNIT.test(unit.rest));
  const isTest = code !== null || SPECIMEN_SUFFIX.test(plain(cells.name));
  if (!cells.name || (!isTest && !looksLikeResult)) return null;

  return {
    section,
    sample,
    code,
    name: cells.name.replace(CODE, '').trim(),
    value: number?.value ?? null,
    raw: result.rest,
    unit: unit.rest,
    range,
    flagged: unit.flagged || result.flagged,
    doubts: number?.ambiguous ? ['separator'] : [],
    line: codeBelow ? `${rowText(row)} (${codeBelow})` : rowText(row),
  };
}

// Meses en catalán y en castellano, por sus tres primeras letras («març» y «marzo» son «mar»).
const MONTHS = [['gen', 'ene'], ['feb'], ['mar'], ['abr'], ['mai', 'may'], ['jun'], ['jul'], ['ago'], ['set', 'sep'], ['oct'], ['nov'], ['des', 'dic']];
const TIME = String.raw`(?:\D{1,5}?(\d{1,2}):(\d{2})(?::\d{2})?)?`;
/** «03/02/2026 7:45:10», «3-2-26» o «3 de febrer de 2026». */
const DATE = new RegExp(String.raw`\b(\d{1,2})(?:[/.-](\d{1,2})[/.-](\d{4}|\d{2})|\s+(?:de\s+|d')?(\p{L}{3})\p{L}*\.?\s+(?:del?\s+)?(\d{4}))\b${TIME}`, 'gu');

/** `2026-02-03T07:45`, o solo el día si no trae hora; null si esa fecha no existe. */
function toDate([, day, month, year, monthName, longYear, hour, minute]: RegExpMatchArray): string | null {
  const d = Number(day);
  const m = month ? Number(month) : MONTHS.findIndex((names) => names.includes(monthName)) + 1;
  const y = year?.length === 2 ? 2000 + Number(year) : Number(year ?? longYear);
  const date = new Date(Date.UTC(y, m - 1, d, Number(hour ?? 0), Number(minute ?? 0)));
  // Un 31 de febrero o las 25:00 no existen: `Date` los movería a otro día sin avisar.
  const exists = date.getUTCDate() === d && date.getUTCMonth() === m - 1 && date.getUTCHours() === Number(hour ?? 0) && Number(minute ?? 0) < 60;
  return exists ? date.toISOString().slice(0, hour ? 16 : 10) : null;
}

type DateKind = 'sample' | 'received' | 'report';

/** De qué es una fecha, por su etiqueta. El orden importa: «recepció de la mostra» no es la extracción. */
function dateKind(label: string): DateKind | null {
  if (/extracci|recollida|recogida|(toma|presa|obtencio?n?) de/.test(label)) return 'sample';
  if (/recepci|entrada|arribada/.test(label)) return 'received';
  if (/(data|fecha).*inform/.test(label)) return 'report';
  if (/inform|valid|impres|signat|firma|tanca|cierre|peticio|licitud|naix|nacim/.test(label)) return null;
  return /(data|fecha|dia).*(mostra|muestra)|(mostra|muestra).*(data|fecha)/.test(label) ? 'sample' : null;
}

/** Las fechas de la línea que interesan. Cada una es de la etiqueta que tiene justo delante. */
function readDates(text: string): { kind: DateKind; date: string }[] {
  const line = plain(text);
  let from = 0;
  return [...line.matchAll(DATE)].flatMap((match) => {
    // Una etiqueta sin fecha («Data d'extracció:») no se queda con la de la siguiente.
    const label = line.slice(from, match.index).replace(/[\s:]+$/, '').split(':').pop() ?? '';
    from = match.index + match[0].length;
    const kind = dateKind(label);
    const date = toDate(match);
    return kind && date ? [{ kind, date }] : [];
  });
}

/** Una sola fecha: la primera hora si son del mismo día; null si son de días distintos. */
function pickDate(dates: Iterable<string>): string | null {
  const sorted = [...dates].sort();
  if (new Set(sorted.map((date) => date.slice(0, 10))).size !== 1) return null;
  return sorted.find((date) => date.includes('T')) ?? sorted[0];
}

const PATIENT = /^(nom( i cognoms)?|nombre( y apellidos)?|cognoms|pacient|paciente)\b[^:]*:\s*(.*)$/;
const OTHER_PERSON = /metge|medic|doctor|sol.?licit|solicit|prescript|centre|centro/;

/** Lo que sigue es de quien pide el análisis: su nombre no es el de la persona. */
const PEOPLE_TITLE = /^(dades|datos) del? (.*)/;

/** «Tipus de mostra / Tipo de muestra: Sang». */
const SAMPLE_TYPE = /^(tipus|tipo) (de )?(mostra|muestra)[^:]*:\s*(.*)$/;

/** «Nom / Nombre: …», con el nombre en la misma celda o en la de al lado. */
function readPatient(row: Row): string | null {
  const cells = toCells(row).map((cell) => cell.text);
  for (const [index, cell] of cells.entries()) {
    const label = plain(cell.slice(0, cell.indexOf(':') + 1));
    if (!PATIENT.test(label) || OTHER_PERSON.test(label)) continue;
    const name = cell.slice(cell.indexOf(':') + 1).trim() || cells[index + 1] || '';
    // La celda de al lado puede ser otra etiqueta, si el nombre está vacío.
    if (/\p{L}{2}/u.test(name) && !/[:\d]/.test(name)) return name;
  }
  return null;
}

/** El laboratorio ya dice qué está fuera de rango: si no cuadra con lo leído, algo se ha leído mal. */
function checkAgainstFlags(results: LabResult[]) {
  // Si no se ve ninguna marca puede que el PDF las lleve dibujadas: que falten no dice nada.
  const readable = results.some((result) => result.flagged);
  for (const { value, range, flagged, doubts } of results) {
    if (value === null || (range.min === null && range.max === null)) continue;
    const outside = (range.min !== null && value < range.min) || (range.max !== null && value > range.max);
    if (readable && outside !== flagged) doubts.push('range-mismatch');
  }
}

/** Un título de apartado dentro de la tabla: una sola celda, en letra más grande que la cabecera. */
function readTitle(row: Row, headerHeight: number): string | null {
  const [cell, ...rest] = toCells(row);
  return !rest.length && cell.height > headerHeight * 1.2 && /^[^\d:]*\p{L}{3}[^\d:]*$/u.test(cell.text) ? cell.text : null;
}

/** Los resultados de un análisis. Lo que no es una prueba (datos personales, firmas) no sale. */
export function parseLabReport(words: readonly Word[]): LabReport {
  const results: LabResult[] = [];
  const dates = { sample: new Set<string>(), received: new Set<string>(), report: new Set<string>() };
  let columns: Column[] | null = null;
  let section = '';
  let sample = '';
  /** El título, cuando entre él y la tabla van los datos de la muestra. */
  let title: string | null = null;
  let aboutPatient = true;
  let patient: string | null = null;
  let previous = '';
  let ignoredLines = 0;
  let headerHeight = Infinity;
  /** Página en la que ya se ha visto la tabla: lo de más arriba es el membrete, no un apartado. */
  let tablePage = 0;
  /** La línea de encima, si es de la tabla, y su resultado. */
  let above: { row: Row; result: LabResult | null } | null = null;

  for (const row of toRows(words)) {
    const text = rowText(row);
    const found = readDates(text);
    // La segunda línea de una cabecera («Resultado», «Unidades») no es otra cabecera.
    const anyHeader = readHeader(row);
    const header: Column[] | null = anyHeader && columns && columns[0].x > 0 && anyHeader[0].x === 0 ? null : anyHeader;
    const line = above;
    above = null;
    const people = plain(text).match(PEOPLE_TITLE);
    if (people) aboutPatient = people[2].startsWith('pacient');
    if (aboutPatient) patient ??= readPatient(row);
    const type = plain(text).match(SAMPLE_TYPE);
    for (const { kind, date } of found) dates[kind].add(date);
    if (type) {
      sample = type[4];
      title = previous;
      columns = null;
    } else if (found.length) {
      // Empieza otro apartado. Sin la fecha de la muestra, la tabla sigue: puede continuar en la página
      // siguiente, y la de llegada puede ir en la cabecera de todas.
      if (found.some(({ kind }) => kind === 'sample')) columns = null;
    } else if (header) {
      // El título del apartado es la línea de encima. En una página que continúa no se repite.
      // Con dos puntos es un dato («Motiu: …»), no un título.
      if (!columns) section = title ?? (previous.includes(':') ? '' : previous);
      title = null;
      columns = header;
      headerHeight = Math.max(...row.map((word) => word.height));
      tablePage = row[0].page;
    } else if (columns) {
      const heading = tablePage === row[0].page ? readTitle(row, headerHeight) : null;
      const codeBelow = line && text.match(LONE_CODE)?.[1];
      if (heading) section = heading;
      else if (line && codeBelow) {
        if (line.result) results.pop();
        const result = readResult(line.row, columns, section, sample, codeBelow);
        if (result) results.push(result);
      } else {
        const result = readResult(row, columns, section, sample);
        if (result) {
          results.push(result);
          tablePage = row[0].page;
        } else ignoredLines++;
        above = { row, result };
      }
    }
    // Una raya entre el título y la tabla no es el título.
    if (/\p{L}/u.test(text)) previous = text;
  }

  checkAgainstFlags(results);
  return { sampledAt: pickDate(dates.sample), receivedAt: pickDate(dates.received), reportedAt: pickDate(dates.report), sampleDates: [...dates.sample], patient, results, ignoredLines };
}

import { describe, expect, it } from 'vitest';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { makePdf, type PdfText } from './make-pdf';
import { parseLabReport, parseNumber } from './parse';
import { LabPdfError, readPdfWords } from './pdf-text';

// Todos los datos de este archivo son inventados.

const X = { name: 27, result: 264, flag: 405, unit: 423, range: 507 };

const header = (y: number): PdfText[] => [
  { x: X.name, y, text: 'Determinació / Determinación' },
  { x: X.result, y, text: 'Resultat / Resultado' },
  { x: 405, y, text: 'Unitats / Unidades' },
  { x: X.range, y, text: 'Rang / Rango' },
];

const sample = (y: number, when = '03/02/2026   7:45:10'): PdfText[] => [
  { x: X.name, y, text: 'Data mostra / Fecha y hora de toma de la muestra:' },
  { x: X.result, y, text: when },
  { x: X.name, y: y - 13, text: 'No Mostra / Número de muestra:' },
  { x: 180, y: y - 13, text: '123456' },
];

const title = (y: number, text: string): PdfText => ({ x: X.name, y, text, size: 17 });

/** Una prueba, con cada columna un poco más abajo que la anterior, como en los de verdad. */
const test = (y: number, name: string, result: string, unit = '', range = '', flag = ''): PdfText[] => [
  { x: X.name, y, text: name },
  { x: X.result, y: y - 1, text: result },
  ...(flag ? [{ x: X.flag, y: y - 2, text: flag, symbol: true }] : []),
  ...(unit ? [{ x: X.unit, y: y - 2, text: unit }] : []),
  ...(range ? [{ x: X.range, y: y - 2, text: range }] : []),
];

const read = async (...pages: PdfText[][]) => parseLabReport(await readPdfWords(makePdf(pages), pdfjs));

describe('leer un análisis en PDF', () => {
  it('saca nombre, código, valor, unidad, rango, apartado y fecha', async () => {
    const report = await read([
      { x: 180, y: 800, text: 'Informe de Resultados de Pruebas de Laboratorio', size: 11 },
      ...sample(700),
      title(660, 'HEMATOLOGIA'),
      ...header(640),
      ...test(626, 'HEMOGRAMA AUTOMATIC (58410-2)', ''),
      ...test(612, 'HEMOGLOBINA (718-7)', '13.20', 'g/dL', '( 12,00 - 18,00 )'),
      ...test(598, 'NEUTROFILS:(%) (770-8)', '41.00', '%', '( 50,00 - 75,00 )', '↓↓'),
      ...test(584, 'LEUCOCITS (6690-2)', '7.10', 'x10E3/µL', '( 4,00 - 11,00 )'),
      ...test(570, 'CAIATS NEUTROFILS:(%) (764-1)', '-'),
    ]);

    expect(report.sampledAt).toBe('2026-02-03T07:45');
    expect(report.results.map(({ code, value }) => [code, value])).toEqual([
      ['58410-2', null],
      ['718-7', 13.2],
      ['770-8', 41],
      ['6690-2', 7.1],
      ['764-1', null],
    ]);
    expect(report.results[1]).toEqual({
      section: 'HEMATOLOGIA',
      sample: '',
      code: '718-7',
      name: 'HEMOGLOBINA',
      value: 13.2,
      raw: '13.20',
      unit: 'g/dL',
      range: { min: 12, max: 18 },
      flagged: false,
      doubts: [],
      line: 'HEMOGLOBINA (718-7) 13.20 g/dL ( 12,00 - 18,00 )',
    });
    // La flecha no se queda pegada a la unidad.
    expect(report.results[2]).toMatchObject({ unit: '%', flagged: true, doubts: [] });
  });

  it('sigue la tabla en la página siguiente, sin repetir la cabecera ni coger los datos personales', async () => {
    const report = await read(
      [...sample(300), title(260, 'HEMATOLOGIA'), ...header(240), ...test(226, 'MONOCITS (742-7)', '0.40', 'x10E3/µL', '( 0,20 - 1,50 )')],
      [
        { x: X.name, y: 740, text: 'Nom: PERSONA INVENTADA' },
        { x: X.result, y: 740, text: 'Edat: 50' },
        { x: X.unit, y: 740, text: 'Història: 000111' },
        ...test(700, 'PLAQUETES (777-3)', '250.00', 'x10E3/µL', '( 150,00 - 450,00 )'),
        { x: X.name, y: 686, text: 'Validat per: METGE INVENTAT' },
        ...sample(600),
        title(560, 'BIOQUIMICA SANG'),
        ...header(540),
        { x: 34, y: 526, text: 'Estratificació per sexe recomanada. 2026' },
        ...test(512, 'UREA SERUM (3091-6)', '30.10', 'mg/dL', '( 13,00 - 42,80 )'),
      ],
    );
    expect(report.results.map(({ code, section }) => [code, section])).toEqual([
      ['742-7', 'HEMATOLOGIA'],
      ['777-3', 'HEMATOLOGIA'],
      ['3091-6', 'BIOQUIMICA SANG'],
    ]);
    // El nombre sale aparte, para comprobar el perfil; nunca entre los resultados.
    expect(report.patient).toBe('PERSONA INVENTADA');
    expect(JSON.stringify(report.results)).not.toContain('INVENTA');
    expect(report.ignoredLines).toBe(3);
    // La misma fecha en dos apartados es una sola.
    expect(report.sampledAt).toBe('2026-02-03T07:45');
  });

  it('no coge el resultado anterior', async () => {
    const report = await read([
      ...header(640),
      { x: 358, y: 640, text: 'Resultat anterior' },
      ...test(626, 'HEMOGLOBINA (718-7)', '13.20', 'g/dL', '( 12,00 - 18,00 )'),
      { x: 358, y: 625, text: '9.90' },
      // Hoy no se ha hecho: el anterior no puede ocupar su sitio.
      ...test(612, 'UREA SERUM (3091-6)', '', 'mg/dL', '( 13,00 - 42,80 )'),
      { x: 358, y: 611, text: '30.10' },
    ]);
    expect(report.results.map(({ value }) => value)).toEqual([13.2, null]);
  });

  it('un resultado que no es exacto no es un número', async () => {
    const report = await read([
      ...header(640),
      ...test(626, 'CA-125 SERUM (10334-1)', '<5', 'U/mL', '( 0,00 - 35,00 )'),
      ...test(612, 'ALTRA (1111-1)', 'Negatiu'),
    ]);
    expect(report.results.map(({ value, raw }) => [value, raw])).toEqual([[null, '<5'], [null, 'Negatiu']]);
  });

  it('duda si las marcas del laboratorio no cuadran con lo leído', async () => {
    const report = await read([
      ...header(640),
      ...test(626, 'HEMOGLOBINA (718-7)', '13.20', 'g/dL', '( 12,00 - 18,00 )', '↑'),
      ...test(612, 'UREA SERUM (3091-6)', '90.10', 'mg/dL', '( 13,00 - 42,80 )'),
      ...test(598, 'CREATININA SERUM (2160-0)', '1.90', 'mg/dL', '( 0,50 - 1,10 )', '↑↑'),
    ]);
    expect(report.results.map(({ doubts }) => doubts)).toEqual([['range-mismatch'], ['range-mismatch'], []]);
  });

  it('con dos fechas de muestra distintas no elige ninguna', async () => {
    const report = await read([...sample(700), ...sample(600, '04/02/2026   8:00:00')]);
    expect(report.sampledAt).toBeNull();
    expect(report.sampleDates).toEqual(['2026-02-03T07:45', '2026-02-04T08:00']);
    expect((await read(sample(700, '31/02/2026   8:00:00'))).sampleDates).toEqual([]);
  });

  it('dice por qué no se puede leer', async () => {
    const problem = (data: Uint8Array) => readPdfWords(data, pdfjs).catch((e: LabPdfError) => e.problem);
    expect(await problem(makePdf([[]]))).toBe('NO_TEXT');
    expect(await problem(makePdf(Array.from({ length: 21 }, () => [{ x: 1, y: 1, text: 'a' }])))).toBe('TOO_LONG');
    expect(await problem(new TextEncoder().encode('esto no es un PDF'))).toBe('NOT_A_PDF');
  });
});

// Otro laboratorio: sin códigos, con las columnas centradas y la fecha de extracción en blanco.
describe('un informe sin códigos', () => {
  const Y = { name: 20, flag: 297, result: 348, unit: 405, range: 478 };
  const head = (y: number): PdfText[] => [
    { x: Y.name, y, text: 'Determinació / Determinación:' },
    { x: 311, y, text: 'Resultat /' },
    { x: 395, y, text: 'Unitats /' },
    { x: 492, y, text: 'Rang /' },
    { x: 311, y: y - 10, text: 'Resultado' },
    { x: 395, y: y - 10, text: 'Unidades' },
    { x: 492, y: y - 10, text: 'Rango' },
  ];
  const line = (y: number, name: string, result: string, unit = '', range: [string, string] | [] = [], flag = ''): PdfText[] =>
    [
      { x: Y.name, y, text: name },
      { x: Y.flag, y, text: flag, symbol: /[↑↓]/.test(flag) },
      { x: Y.result, y, text: result },
      { x: Y.unit, y, text: unit },
      ...range.flatMap((limit, i) => [{ x: i ? 520 : Y.range, y, text: limit }, ...(i ? [] : [{ x: 508, y, text: '-' }])]),
    ].filter(({ text }) => text);
  const block = (y: number, name: string, sampleType: string, received: string, extracted = ''): PdfText[] => [
    { x: Y.name, y: y + 24, text: name, size: 12 },
    { x: Y.name, y, text: 'Tipus de mostra / Tipo de muestra:' },
    { x: 220, y, text: sampleType },
    { x: Y.name, y: y - 11, text: 'Número de mostra / Número de muestra:' },
    { x: Y.name, y: y - 22, text: "Data i hora d'extracció / Fecha y hora de toma de la muestra:" },
    ...(extracted ? [{ x: 330, y: y - 22, text: extracted }] : []),
    { x: Y.name, y: y - 33, text: 'Data i hora de recepció / Fecha y hora de recepción:' },
    { x: 330, y: y - 33, text: received },
    ...head(y - 52),
  ];
  const footer: PdfText = { x: 240, y: 30, text: 'Ciutat, dimarts, 3 de febrer de 2026' };

  it('lee las columnas centradas, las marcas, la muestra y la fecha de llegada', async () => {
    const report = await read(
      [
        { x: Y.name, y: 780, text: 'Dades del pacient / Datos del paciente' },
        { x: Y.name, y: 760, text: 'Dades del sol·licitant / Datos del solicitante' },
        { x: Y.name, y: 745, text: 'Nom / Nombre: METGE INVENTAT' },
        ...block(600, 'Hematimetria', 'Sang', '3/2/26 8:40'),
        ...line(530, 'Hemograma-Sang', ''),
        { x: 50, y: 519, text: 'Mètode / Tècnica: Impedància >100mM' },
        ...line(500, 'Eritròcits-Sang', '4.10', '10^6/µL', ['3.8', '4.8']),
        ...line(480, 'Hemoglobina-Sang', '11.2', 'g/dL', ['12', '15'], '↓'),
        footer,
      ],
      [
        ...line(600, 'Hemoglobina-Sang', '11.2', 'g/dL', ['12', '15'], '↓'),
        ...line(575, 'C.H.C.M-Sang', '32.8', 'g/dL', ['31.5', '34.5']),
        // La marca, en una letra que no se conoce.
        ...line(550, 'A.D.E-Sang', '15.1', '%', ['11.6', '14'], 'â'),
        ...line(525, 'Eritroblats-Sang', '0.02'),
        footer,
      ],
      [
        ...block(700, 'Bioquímica orina', 'Orina', '3/2/26 8:31'),
        ...line(620, 'Creatinina', '90', 'mg/dL', ['20', '300']),
        ...block(500, 'Bioquímica sèrum', 'Sèrum', '3/2/26 8:31'),
        ...line(420, 'Creatinina-Sèrum', '0.80', 'mg/dL', ['0.51', '0.95']),
      ],
    );
    expect(report.results.map(({ name, sample: from, section, value, unit, range, flagged, doubts }) => [name, from, section, value, unit, range.min, range.max, flagged, doubts.length])).toEqual([
      ['Hemograma-Sang', 'sang', 'Hematimetria', null, '', null, null, false, 0],
      ['Eritròcits-Sang', 'sang', 'Hematimetria', 4.1, '10^6/μL', 3.8, 4.8, false, 0],
      ['Hemoglobina-Sang', 'sang', 'Hematimetria', 11.2, 'g/dL', 12, 15, true, 0],
      ['Hemoglobina-Sang', 'sang', 'Hematimetria', 11.2, 'g/dL', 12, 15, true, 0],
      ['C.H.C.M-Sang', 'sang', 'Hematimetria', 32.8, 'g/dL', 31.5, 34.5, false, 0],
      ['A.D.E-Sang', 'sang', 'Hematimetria', 15.1, '%', 11.6, 14, true, 0],
      ['Eritroblats-Sang', 'sang', 'Hematimetria', 0.02, '', null, null, false, 0],
      ['Creatinina', 'orina', 'Bioquímica orina', 90, 'mg/dL', 20, 300, false, 0],
      ['Creatinina-Sèrum', 'serum', 'Bioquímica sèrum', 0.8, 'mg/dL', 0.51, 0.95, false, 0],
    ]);
    // La extracción está en blanco: no se rellena con la de llegada, que va aparte.
    expect(report.sampledAt).toBeNull();
    expect(report.sampleDates).toEqual([]);
    // Dos del mismo día: la primera.
    expect(report.receivedAt).toBe('2026-02-03T08:31');
    // El nombre de quien lo pide no es el de la persona.
    expect(report.patient).toBeNull();
  });

  it('no pierde el mínimo del rango aunque caiga en otra columna, ni toma la raya por el título', async () => {
    // Los mínimos van alineados a la derecha, junto al guion: el ancho empieza antes que la columna.
    const ranged = (y: number, name: string, unit: string, min: string, max: string) => [
      ...line(y, name, '5.0', unit),
      { x: 504 - 5 * min.length, y, text: min },
      { x: 508, y, text: '-' },
      { x: 520, y, text: max },
    ];
    const report = await read([
      // La cabecera del rango, más a la derecha; y una raya entre el título y los datos de la muestra.
      ...block(600, 'Hematimetria', 'Sang', '3/2/26 8:40').map((text) => (text.text === 'Rang /' ? { ...text, x: 512 } : text)),
      { x: Y.name, y: 612, text: '____________________' },
      ...ranged(500, 'Plaquetes-Sang', '10^3/µL', '140', '400'),
      ...ranged(480, 'Urea-Sang', 'mg/dL', '15.5', '45.5'),
      ...ranged(460, 'Leucòcits-Sang', '10^3/µL', '4', '10'),
    ]);
    expect(report.results.map(({ section, unit, range }) => [section, unit, range.min, range.max])).toEqual([
      ['Hematimetria', '10^3/μL', 140, 400],
      ['Hematimetria', 'mg/dL', 15.5, 45.5],
      ['Hematimetria', '10^3/μL', 4, 10],
    ]);
  });

  it('el resultado anterior no se toma por el mínimo del rango', async () => {
    const report = await read([
      ...header(640).filter(({ x }) => x !== X.range),
      { x: 470, y: 640, text: 'Anterior' },
      { x: 520, y: 640, text: 'Rang' },
      ...test(626, 'HEMOGLOBINA (718-7)', '13.20', 'g/dL'),
      { x: 495, y: 624, text: '9.90' },
      { x: 520, y: 624, text: '- 18,00' },
    ]);
    expect(report.results[0].range).toEqual({ min: null, max: null });
  });

  it('si la de extracción está, manda sobre la de llegada', async () => {
    const report = await read(block(600, 'Hematimetria', 'Sang', '3/2/26 8:40', '3/2/26 7:55'));
    expect(report.sampledAt).toBe('2026-02-03T07:55');
  });
});

// Otro más: la cabecera no pone título a los nombres, y el del apartado va debajo, centrado.
describe('un informe con la cabecera sin columna de nombres', () => {
  const head = (y: number): PdfText[] => [
    { x: 208, y, text: 'RESULTAT', size: 8 },
    { x: 337, y, text: 'UNITATS', size: 8 },
    { x: 423, y, text: 'VALORS DE REFERÈNCIA', size: 8 },
  ];
  const line = (y: number, name: string, result = '', unit = '', range = ''): PdfText[] =>
    [
      { x: 18, y, text: name, size: 7 },
      { x: 208, y: y + 1, text: result, size: 8 },
      { x: 343, y: y + 1, text: unit, size: 8 },
      { x: 443, y: y + 1, text: range, size: 8 },
    ].filter(({ text }) => text);
  const top: PdfText[] = [
    { x: 55, y: 800, text: "SERVEI D'ANALISIS INVENTAT", size: 13 },
    { x: 18, y: 700, text: 'Nom: ROSA EJEMPLO', size: 8 },
    { x: 18, y: 640, text: 'MOTIU PETICIÓ: res', size: 8 },
  ];
  const bottom: PdfText[] = [
    { x: 11, y: 30, text: 'Data Informe :', size: 8 },
    { x: 90, y: 30, text: '04/02/2026', size: 8 },
    { x: 155, y: 30, text: '12:35:48', size: 8 },
  ];

  it('lee la tabla, los apartados y los códigos partidos, y sigue en la página siguiente', async () => {
    const report = await read(
      [
        ...top,
        ...head(620),
        { x: 235, y: 602, text: 'HEMATOLOGIA', size: 14 },
        ...line(585, 'HEMOGRAMA AUTOMATIC (58410-2)'),
        ...line(572, 'LEUCOCITS (6690-2)', '5.20', 'x10E3/µL', '( 4,00 - 11,00 )'),
        ...line(555, 'MIELO/METAMIELOCITS NEUTROF %', '-'),
        ...line(543, '(740-1)'),
        ...line(528, 'UN NOM MOLT LLARG DE LIMFOCITS', '33.00', '%', '( 15,00 - 50,00 )'),
        ...line(516, '(736-9)'),
        { x: 221, y: 480, text: 'ORINA', size: 14 },
        ...line(460, 'GLUCOSA', '3.00', 'mg/dL', '( 0,00 - 15,00 )'),
        ...bottom,
      ],
      [
        ...top,
        ...head(620),
        ...line(605, 'CREATININA', '90.00', 'mg/dL', '( 20,00 - 300,00 )'),
        { x: 40, y: 585, text: 'Canvi valors de referència població adulta. ABIM 2022', size: 8 },
        { x: 221, y: 560, text: 'BIOQUIMICA SANG', size: 14 },
        ...line(540, 'UREA SERUM (3091-6)', '30.10', 'mg/dL', '( 13,00 - 42,80 )'),
        ...bottom,
      ],
    );
    expect(report.results.map(({ section, code, value, unit, range }) => [section, code, value, unit, range.min, range.max])).toEqual([
      ['HEMATOLOGIA', '58410-2', null, '', null, null],
      ['HEMATOLOGIA', '6690-2', 5.2, 'x10E3/μL', 4, 11],
      ['HEMATOLOGIA', '740-1', null, '', null, null],
      ['HEMATOLOGIA', '736-9', 33, '%', 15, 50],
      ['ORINA', null, 3, 'mg/dL', 0, 15],
      // El membrete de la segunda página no es un apartado: sigue siendo orina.
      ['ORINA', null, 90, 'mg/dL', 20, 300],
      ['BIOQUIMICA SANG', '3091-6', 30.1, 'mg/dL', 13, 42.8],
    ]);
    expect(report.patient).toBe('ROSA EJEMPLO');
    expect([report.sampledAt, report.receivedAt, report.reportedAt]).toEqual([null, null, '2026-02-04T12:35']);
  });
});

describe('fechas', () => {
  const dates = async (text: string) => {
    const { sampledAt, receivedAt } = await read([{ x: 27, y: 700, text }]);
    return [sampledAt, receivedAt];
  };
  it.each([
    ['Fecha de extracción: 3-2-26 9:05', '2026-02-03T09:05', null],
    ['Data recollida: 3/2/2026 8:10', '2026-02-03T08:10', null],
    ['Fecha extracción: 03.02.2026', '2026-02-03', null],
    ["Data d'extracció: 3 de febrer de 2026, 9:05 h", '2026-02-03T09:05', null],
    ['Fecha toma de muestra: 5 de enero de 2026', '2026-01-05', null],
    ["Data d'extracció: 3 d'abril de 2026", '2026-04-03', null],
    // Varias en la misma línea: cada una con su etiqueta.
    ['Fecha extracción: 03/02/2026 07:45:10 Fecha recepción: 03/02/2026 08:30', '2026-02-03T07:45', '2026-02-03T08:30'],
    ["Data d'extracció: Data de recepció: 3/2/26 8:30", null, '2026-02-03T08:30'],
    ['Fecha de recepción de la muestra: 03/02/2026 08:30', null, '2026-02-03T08:30'],
    // Las que no sirven.
    ['Fecha de validación de la muestra: 04/02/2026', null, null],
    ['Fecha de nacimiento: 03/02/1970', null, null],
    ["Data de tancament d'informe: 4 de febrer de 2026", null, null],
    ['Fecha extracción: 31/2/26', null, null],
  ])('%s', async (text, sampled, received) => {
    expect(await dates(text)).toEqual([sampled, received]);
  });
});

describe('números', () => {
  it.each([
    ['12.50', 12.5, false],
    ['12,50', 12.5, false],
    ['304', 304, false],
    ['0.250', 0.25, false],
    ['250.000', 250, true],
    ['1.234,5', 1234.5, false],
    ['1,234.5', 1234.5, false],
    ['1.234.567', 1234567, false],
  ])('%s', (text, value, ambiguous) => {
    expect(parseNumber(text)).toEqual({ value, ambiguous });
  });

  it.each(['-', '<5', '1.2.3', 'Negatiu', '12a', ''])('«%s» no lo es', (text) => {
    expect(parseNumber(text)).toBeNull();
  });
});

describe('de quién es el análisis', () => {
  const patient = async (...texts: PdfText[]) => (await read([...texts, ...sample(700), title(660, 'HEMATOLOGIA'), ...header(640)])).patient;

  it('lo saca de su etiqueta, en la misma celda o en la de al lado', async () => {
    expect(await patient({ x: 27, y: 780, text: 'Nom / Nombre: ROSA EJEMPLO' })).toBe('ROSA EJEMPLO');
    expect(await patient({ x: 27, y: 780, text: 'Paciente:' }, { x: 180, y: 780, text: 'ROSA EJEMPLO' })).toBe('ROSA EJEMPLO');
  });

  it('no lo confunde con el médico, con otra etiqueta ni con un número', async () => {
    expect(await patient({ x: 27, y: 780, text: 'Nom del metge: DOCTORA EJEMPLO' })).toBeNull();
    expect(await patient({ x: 27, y: 780, text: 'Nombre:' }, { x: 180, y: 780, text: 'Sexo: M' })).toBeNull();
    expect(await patient({ x: 27, y: 780, text: 'Paciente: 12345' })).toBeNull();
  });
});

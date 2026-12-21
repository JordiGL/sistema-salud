import { makePdf, type PdfText } from '../src/lib/lab/make-pdf';

const X = { name: 27, result: 264, unit: 423, range: 507 };
const line = (y: number, name: string, result = '', unit = '', range = ''): PdfText[] =>
  [
    { x: X.name, y, text: name },
    { x: X.result, y, text: result },
    { x: X.unit, y, text: unit },
    { x: X.range, y, text: range },
  ].filter(({ text }) => text);
const header = (y: number) => line(y, 'Determinació / Determinación', 'Resultat / Resultado', 'Unitats / Unidades', 'Rang / Rango');

export const PATIENT = 'ROSA EJEMPLO INVENTADA';

/** Un análisis inventado, con la disposición de los de verdad. */
export function labPdf() {
  const page = [
    ...line(790, `Nom / Nombre: ${PATIENT}`),
    ...line(760, 'Data mostra / Fecha y hora de toma de la muestra:', '03/02/2026   7:45:10'),
    { x: X.name, y: 720, text: 'HEMATOLOGIA', size: 17 },
    ...header(700),
    ...line(686, 'HEMOGLOBINA (718-7)', '11.40', 'g/dL', '( 12,00 - 18,00 )'),
    ...line(672, 'LEUCOCITS (6690-2)', '5.20', 'x10E3/µL', '( 4,00 - 11,00 )'),
    ...line(658, 'PLAQUETES (777-3)', '231.000', 'x10E3/µL', '( 150,00 - 450,00 )'),
    ...line(644, 'CAIATS NEUTROFILS:(%) (764-1)', '-', '%'),
    ...line(600, 'Data mostra / Fecha y hora de toma de la muestra:', '03/02/2026   7:45:10'),
    { x: X.name, y: 560, text: 'BIOQUIMICA SANG', size: 17 },
    ...header(540),
    ...line(526, 'GLUCOSA SERUM (2345-7)', '92.00', 'mg/dL', '( 70,00 - 110,00 )'),
    ...line(512, 'FOSFATASA ALCALINA SERUM (6768-6)', '128.00', 'U.I.', '( 30,00 - 120,00 )'),
    ...line(498, 'PROTEINA C REACTIVA (1988-5)', '<0.5', 'mg/L', '( 0,00 - 5,00 )'),
    ...line(484, 'CA-125 SERUM (10334-1)', '14.00', 'U/mL', '( 0,00 - 35,00 )'),
  ];
  return { name: 'analisis-rosa-ejemplo.pdf', mimeType: 'application/pdf', buffer: Buffer.from(makePdf([page])) };
}

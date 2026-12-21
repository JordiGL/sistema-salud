// Prueba la lectura de un análisis en PDF, sin salir de este ordenador:
//   npm run analisis -- "C:\ruta\analisis.pdf"
//   Con --detalle al final enseña además dónde está cada trozo de las cabeceras y de las pruebas.
// No guarda nada ni usa la red. Los datos personales no se enseñan: solo cuántas líneas se han saltado.
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';

// El código de la web importa sin extensión («./rows»); Node la necesita.
registerHooks({
  resolve: (specifier, context, next) =>
    next(/^\.\.?\/.*\/?[\w-]+$/.test(specifier) && context.parentURL?.includes('/src/lib/lab/') ? `${specifier}.ts` : specifier, context),
});

const file = process.argv[2];
if (!file) {
  console.error('Falta el archivo: npm run analisis -- "C:\\ruta\\analisis.pdf"');
  process.exit(1);
}

const [{ readPdfWords }, { parseLabReport }, { rowText, toRows }, pdfjs] = await Promise.all([
  import('../src/lib/lab/pdf-text.ts'),
  import('../src/lib/lab/parse.ts'),
  import('../src/lib/lab/rows.ts'),
  import('pdfjs-dist/legacy/build/pdf.mjs'),
]);

const PROBLEMS = {
  TOO_BIG: 'Pesa más de 10 MB.',
  TOO_LONG: 'Tiene más de 20 páginas.',
  PASSWORD: 'Tiene contraseña.',
  NOT_A_PDF: 'No es un PDF, o está dañado.',
  NO_TEXT: 'Es una imagen: no lleva texto que leer.',
};
const DOUBTS = { separator: '¿decimal o miles?', 'range-mismatch': 'no cuadra con la marca del laboratorio' };

try {
  const words = await readPdfWords(new Uint8Array(await readFile(file)), pdfjs);
  const report = parseLabReport(words);
  const limit = (value) => value ?? '…';
  console.log(`\nMuestra: ${report.sampledAt?.replace('T', ' ') ?? `sin decidir (${report.sampleDates.join(', ') || 'no se ha encontrado'})`}`);
  if (!report.sampledAt) console.log(`Llegada al laboratorio: ${report.receivedAt?.replace('T', ' ') ?? 'no se ha encontrado'}`);
  if (!report.sampledAt && !report.receivedAt) console.log(`Informe: ${report.reportedAt?.replace('T', ' ') ?? 'no se ha encontrado'}`);
  // El nombre no se enseña: solo si se ha encontrado.
  console.log(`Nombre: ${report.patient ? 'encontrado' : 'no se ha encontrado'}`);
  let section;
  for (const r of report.results) {
    if (r.section !== section) console.log(`\n${(section = r.section) || '(sin apartado)'}`);
    const range = r.range.min === null && r.range.max === null ? '' : `[${limit(r.range.min)} – ${limit(r.range.max)}]`;
    const notes = [r.flagged && 'fuera de rango', ...r.doubts.map((d) => `DUDA: ${DOUBTS[d]}`)].filter(Boolean).join(' · ');
    console.log(
      `  ${(r.code ?? 'sin código').padEnd(10)} ${r.name.slice(0, 34).padEnd(34)} ${String(r.value ?? `(${r.raw || 'vacío'})`).padStart(9)} ${r.unit.padEnd(10)} ${range.padEnd(14)} ${notes}`,
    );
  }
  const read = report.results.filter((r) => r.value !== null).length;
  console.log(`\n${read} resultados con número, ${report.results.length - read} sin él y ${report.ignoredLines} líneas saltadas.\n`);
  if (process.argv.includes('--detalle')) {
    // Las líneas con fecha, para saber cómo las llama el laboratorio. Lo que no sea una de estas
    // palabras se tapa: ahí van los datos personales.
    const known = /^(data|dia|fecha|hora|de|del|la|i|y|d'|l'|mostra|muestra|extraccio|extraccion|recollida|recogida|obtencio|obtencion|recepcio|recepcion|entrada|registre|registro|peticio|peticion|sol.licitud|solicitud|informe|validacio|validacion|ingres|ingreso|analisi|analisis|analitica|visita|naixement|nacimiento|edat|edad|sexe|sexo|hores|horas)$/;
    const plain = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    console.log('Líneas con fecha:');
    for (const row of toRows(words)) {
      const text = rowText(row);
      if (!/\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}/.test(text)) continue;
      const hidden = text.replace(/\d/g, '0').replace(/\p{L}[\p{L}\p{M}'’·.]*/gu, (word) => (known.test(plain(word)) ? word : '…'));
      console.log(`  ${hidden}`);
    }
    // Solo cabeceras y pruebas: el resto de líneas puede llevar datos personales.
    const lines = new Set(report.results.map((r) => r.line));
    for (const row of toRows(words)) {
      if (!lines.has(rowText(row)) && !/^(determinaci|resultat)/i.test(rowText(row))) continue;
      const code = (text) => text.replace(/[^\x20-\x7e\u00c0-\u00ff]/g, (char) => `\\u${char.charCodeAt(0).toString(16)}`);
      console.log(row.map(({ x, width, text }) => `${Math.round(x)}-${Math.round(x + width)} «${code(text)}»`).join('  '));
    }
  }
} catch (error) {
  console.error(`No se ha podido leer. ${PROBLEMS[error.problem] ?? error.message}`);
  process.exit(1);
}

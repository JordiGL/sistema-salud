import { parseLabReport, type LabReport } from './parse';
import { LabPdfError, MAX_PDF_BYTES, readPdfWords } from './pdf-text';

/**
 * Lee un análisis en este dispositivo: el archivo no sale de él. El lector pesa mucho y se descarga
 * solo al usarlo, desde el propio dominio. La versión «legacy» también va en móviles de hace unos años.
 */
export async function readLabPdf(file: File, password?: string): Promise<LabReport> {
  if (file.size > MAX_PDF_BYTES) throw new LabPdfError('TOO_BIG');
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).href;
  return parseLabReport(await readPdfWords(new Uint8Array(await file.arrayBuffer()), pdfjs, password));
}

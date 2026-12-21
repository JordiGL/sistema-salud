import type { Word } from './rows';

/** Lo que se usa de `pdfjs-dist`. Se recibe hecho: pesa mucho y cada sitio lo carga a su manera. */
type Pdfjs = Pick<typeof import('pdfjs-dist'), 'getDocument'>;

export const MAX_PDF_BYTES = 10 * 1024 * 1024;
export const MAX_PDF_PAGES = 20;

/** Por qué no se ha podido leer. El texto lo pone la pantalla. */
export type LabPdfProblem = 'TOO_BIG' | 'TOO_LONG' | 'PASSWORD' | 'NOT_A_PDF' | 'NO_TEXT';

export class LabPdfError extends Error {
  readonly problem: LabPdfProblem;

  constructor(problem: LabPdfProblem) {
    super(problem);
    this.problem = problem;
    this.name = 'LabPdfError';
  }
}

/** Palabras del PDF con su sitio en la página. Todo ocurre en el dispositivo. */
export async function readPdfWords(data: Uint8Array, pdfjs: Pdfjs, password?: string): Promise<Word[]> {
  if (data.byteLength > MAX_PDF_BYTES) throw new LabPdfError('TOO_BIG');
  const task = pdfjs.getDocument({ data, password, verbosity: 0 });
  try {
    const pdf = await task.promise.catch((error: unknown) => {
      const name = error instanceof Error ? error.name : '';
      throw new LabPdfError(name === 'PasswordException' ? 'PASSWORD' : 'NOT_A_PDF');
    });
    if (pdf.numPages > MAX_PDF_PAGES) throw new LabPdfError('TOO_LONG');

    const words: Word[] = [];
    for (let page = 1; page <= pdf.numPages; page++) {
      const { items } = await (await pdf.getPage(page)).getTextContent();
      for (const item of items) {
        if (!('str' in item) || !item.str.trim()) continue;
        const [, , , , x, y] = item.transform as number[];
        words.push({ page, x, y, width: item.width, height: item.height, text: item.str.trim() });
      }
    }
    // Un escaneado no lleva texto: es una foto.
    if (!words.length) throw new LabPdfError('NO_TEXT');
    return words;
  } finally {
    await task.destroy();
  }
}

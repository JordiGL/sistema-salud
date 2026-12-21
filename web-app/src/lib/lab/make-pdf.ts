// Solo para los tests: un PDF mínimo con textos en un sitio, sin librerías ni datos reales.

export interface PdfText {
  x: number;
  y: number;
  text: string;
  size?: number;
  /** Flechas: van en la letra Symbol, que es la que las tiene de serie. */
  symbol?: boolean;
}

const latin1 = (text: string) => Uint8Array.from(text, (char) => char.charCodeAt(0));
const escaped = (text: string) => text.replace(/[\\()]/g, '\\$&').replace(/↑/g, '\xAD').replace(/↓/g, '\xAF');

export function makePdf(pages: PdfText[][]): Uint8Array {
  const objects: string[] = [
    '<</Type/Catalog/Pages 2 0 R>>',
    `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}]>>`,
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>',
    '<</Type/Font/Subtype/Type1/BaseFont/Symbol>>',
  ];
  for (const texts of pages) {
    const content = texts
      .map(({ x, y, text, size = 9, symbol }) => `BT /${symbol ? 'F2' : 'F1'} ${size} Tf ${x} ${y} Td (${escaped(text)}) Tj ET`)
      .join('\n');
    objects.push(
      `<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R/F2 4 0 R>>>>/Contents ${objects.length + 2} 0 R>>`,
      `<</Length ${content.length}>>stream\n${content}\nendstream`,
    );
  }

  let file = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const at = file.length;
    file += `${i + 1} 0 obj${object}endobj\n`;
    return at;
  });
  const xref = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  file += offsets.map((at) => `${String(at).padStart(10, '0')} 00000 n \n`).join('');
  file += `trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  return latin1(file);
}

import { NextResponse } from 'next/server';

/** El programa completo para una placa nueva (esp32-app/README.md, «Publicar una versión»). */
const PROGRAM = 'https://github.com/JordiGL/sistema-salud/releases/download/esp32/esp32-completo.bin';

// Lo graba el navegador desde Ajustes → Bases. Pasa por aquí porque GitHub no deja que lo lea otra web.
export async function GET() {
  const program = await fetch(PROGRAM, { cache: 'no-store' }).catch(() => null);
  if (!program?.ok) return NextResponse.json({ error: 'NOT_AVAILABLE' }, { status: 502 });
  return new NextResponse(program.body, {
    headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'public, max-age=0, s-maxage=300' },
  });
}

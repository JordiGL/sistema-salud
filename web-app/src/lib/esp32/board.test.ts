import { afterEach, describe, expect, it, vi } from 'vitest';
import { BoardLostError, hasSerial, openBoard } from './board';

/** Placa de mentira: `answer` dice qué manda por el cable a cada línea que recibe. */
function fakePort(answer: (line: string) => string | undefined) {
  let out!: ReadableStreamDefaultController<Uint8Array>;
  const received: string[] = [];
  const send = (text: string) => out.enqueue(new TextEncoder().encode(text));
  const port = {
    readable: new ReadableStream<Uint8Array>({ start: (controller) => void (out = controller) }) as ReadableStream<Uint8Array> | null,
    writable: new WritableStream<Uint8Array>({
      write: (chunk) => {
        const line = new TextDecoder().decode(chunk).trimEnd();
        received.push(line);
        const text = answer(line);
        if (text) send(text);
      },
    }),
    open: vi.fn(async () => {}),
    close: vi.fn(async () => {}),
  };
  const unplug = () => {
    port.readable = null;
    out.error(new Error('NetworkError'));
  };
  return { port, received, send, unplug };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('openBoard', () => {
  it('encuentra la respuesta entre lo demás que sale por el cable, aunque llegue a trozos', async () => {
    const { port, send } = fakePort((line) => {
      if (line !== '@estado') return;
      send('[     3.2] Base de Vitalai 0.1.2\n@{"version":"0.1.2","onl');
      return 'ine":false,"known":true}\r\n';
    });
    const board = await openBoard(port);
    expect(await board.status(1000)).toEqual({ version: '0.1.2', online: false, known: true });
    await board.close();
    expect(port.close).toHaveBeenCalledOnce();
  });

  it('repite la pregunta mientras arranca, y sin respuesta devuelve null', async () => {
    vi.useFakeTimers();
    let asked = 0;
    const { port } = fakePort((line) => (line === '@estado' && ++asked === 3 ? '@{"version":"0.1.2","online":true,"known":true}\n' : 'Órdenes: wifi · enlazar CODIGO\n'));
    const board = await openBoard(port);
    const status = board.status(8000);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await status).toMatchObject({ online: true });
    const none = board.pair('K7MQ-3XPD');
    await vi.advanceTimersByTimeAsync(120_000);
    expect(await none).toEqual({ paired: false, password: '' });
  });

  it('al enlazarla dice la contraseña de su red; una sin actualizar, no', async () => {
    const answers = ['@{"paired":true,"password":"abcdefghjkmn"}\n', '@{"paired":true}\n'];
    const { port } = fakePort(() => answers.shift());
    const board = await openBoard(port);
    expect(await board.pair('K7MQ-3XPD')).toEqual({ paired: true, password: 'abcdefghjkmn' });
    expect(await board.pair('K7MQ-3XPD')).toEqual({ paired: true, password: '' });
  });

  it('manda la wifi tal cual, con espacios y comillas, y no confunde una respuesta atrasada', async () => {
    const { port, received } = fakePort((line) =>
      line.startsWith('@wifi') ? '@{"version":"0.1.2","online":false,"known":false}\n@{"joined":true}\n' : undefined);
    const board = await openBoard(port);
    expect(await board.join('Mi casa', ' a"b\\ñ ')).toBe(true);
    expect(JSON.parse(received[0].slice('@wifi '.length))).toEqual({ ssid: 'Mi casa', password: ' a"b\\ñ ' });
  });

  it('avisa si se suelta el cable', async () => {
    const { port, unplug } = fakePort(() => undefined);
    const board = await openBoard(port);
    const waiting = board.join('Casa', '');
    setTimeout(unplug, 5);
    await expect(waiting).rejects.toBeInstanceOf(BoardLostError);
    await expect(board.pair('K7MQ-3XPD')).rejects.toBeInstanceOf(BoardLostError);
  });
});

describe('hasSerial', () => {
  it('solo en un ordenador con Chrome o Edge', () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Windows NT 10.0)' });
    expect(hasSerial()).toBe(false);
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Windows NT 10.0)', serial: {} });
    expect(hasSerial()).toBe(true);
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Linux; Android 16)', serial: {} });
    expect(hasSerial()).toBe(false);
  });
});

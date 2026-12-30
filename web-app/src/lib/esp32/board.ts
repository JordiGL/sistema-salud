/** La placa ESP32 por el cable USB, con lo poco de Web Serial que usa la app (TypeScript no trae sus tipos). */

export interface BoardPort {
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
  open(options: { baudRate: number; bufferSize?: number }): Promise<void>;
  close(): Promise<void>;
}
type SerialApi = { requestPort(options: { filters: { usbVendorId: number }[] }): Promise<BoardPort> };

const api = () => (typeof navigator === 'undefined' ? undefined : (navigator as { serial?: SerialApi }).serial);

/** Solo Chrome y Edge de ordenador: en Android existe, pero no llega a lo conectado por USB. */
export const hasSerial = () => !!api() && !/android/i.test(navigator.userAgent);

/** Los conversores USB que llevan estas placas (WCH, Silicon Labs y FTDI): así la lista no enseña otras cosas. */
const USB_VENDORS = [0x1a86, 0x10c4, 0x0403];

/** Abre la lista de puertos. Tiene que llamarse desde un toque. */
export const chooseBoardPort = () => api()!.requestPort({ filters: USB_VENDORS.map((usbVendorId) => ({ usbVendorId })) });

const BAUD_RATE = 115_200;
/** Recién encendida aún no escucha: se le vuelve a preguntar. */
const REPEAT_MS = 1_000;
/** Contando con que vuelva a la wifi y con que lo repita si no llega a la API. */
const PAIR_MS = 120_000;

export type BoardStatus = { version: string; online: boolean; known: boolean };
type Answer = Partial<BoardStatus & { joined: boolean; paired: boolean; password: string }>;

/** Se ha soltado el cable o se ha cerrado la ventana. */
export class BoardLostError extends Error {}

/** Conversación con el programa de la placa: las órdenes «@…» de esp32-app/src/main.cpp. */
export async function openBoard(port: BoardPort) {
  await port.open({ baudRate: BAUD_RATE, bufferSize: 4096 });
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  let closing = false;
  let lost = false;
  let waiting: { key: keyof Answer; done: (answer: Answer | null) => void; fail: () => void } | null = null;

  const hear = (line: string) => {
    const start = line.indexOf('@{');
    if (start < 0) return;
    try {
      const answer = JSON.parse(line.slice(start + 1)) as Answer;
      if (waiting && waiting.key in answer) waiting.done(answer);
    } catch {
      // Una línea a medias, de cuando se enciende.
    }
  };

  const drop = () => {
    lost = true;
    waiting?.fail();
  };

  const listening = (async () => {
    // Un error de lectura (ruido al reiniciarse) da un canal nuevo; sin cable, ninguno.
    while (port.readable && !closing) {
      reader = port.readable.getReader();
      const decoder = new TextDecoder();
      let text = '';
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          const lines = (text + decoder.decode(value, { stream: true })).split('\n');
          text = lines.pop()!;
          lines.forEach(hear);
        }
        break;
      } catch {
        // Sigue con el canal nuevo, si lo hay.
      } finally {
        reader.releaseLock();
      }
    }
    drop();
  })();

  const write = async (text: string) => {
    if (!port.writable) throw new BoardLostError();
    const writer = port.writable.getWriter();
    try {
      await writer.write(new TextEncoder().encode(`${text}\n`));
    } catch {
      throw new BoardLostError();
    } finally {
      writer.releaseLock();
    }
  };

  /** Manda una orden y espera su respuesta; null si no llega a tiempo. */
  const ask = (order: string, key: keyof Answer, ms: number, repeat = false) =>
    new Promise<Answer | null>((resolve, reject) => {
      const end = (finish: () => void) => {
        clearTimeout(limit);
        clearInterval(again);
        waiting = null;
        finish();
      };
      const fail = () => end(() => reject(new BoardLostError()));
      const limit = setTimeout(() => end(() => resolve(null)), ms);
      const again = repeat ? setInterval(() => void write(order).catch(fail), REPEAT_MS) : undefined;
      waiting = { key, done: (answer) => end(() => resolve(answer)), fail };
      if (lost) fail();
      else void write(order).catch(fail);
    });

  return {
    /** Qué programa lleva y si tiene wifi; null si no lleva el nuestro (o es anterior a la 0.1.2). */
    status: (ms: number) => ask('@estado', 'version', ms, true) as Promise<BoardStatus | null>,
    join: async (ssid: string, password: string) =>
      (await ask(`@wifi ${JSON.stringify({ ssid, password })}`, 'joined', 100_000))?.joined ?? false,
    /** `password`: la de su red, para la etiqueta; las anteriores a la 0.1.3 no la dicen. */
    pair: async (code: string) => {
      const answer = await ask(`@enlazar ${code}`, 'paired', PAIR_MS);
      return { paired: answer?.paired ?? false, password: answer?.password ?? '' };
    },
    close: async () => {
      if (closing) return;
      closing = true;
      await reader?.cancel().catch(() => {});
      await listening;
      await port.close().catch(() => {});
    },
  };
}
export type Board = Awaited<ReturnType<typeof openBoard>>;

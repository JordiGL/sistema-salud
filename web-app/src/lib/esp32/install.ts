import type { BoardPort } from './board';

/** De dónde sale el programa completo: la última versión publicada (src/app/api/esp32). */
const PROGRAM_URL = '/api/esp32';
const BAUD_RATE = 460_800;
/** Aquí guarda la placa la wifi y el enlace (esp32-app/particiones.csv): no se toca. */
const SETTINGS = { start: 0x9000, end: 0xe000 };
/** Con lo que empieza un programa de Espressif. */
const IMAGE_MAGIC = 0xe9;

/** `chip`: no es la placa que toca. `download`: no se ha podido bajar. `boot`: no se deja grabar. */
export class InstallError extends Error {
  constructor(readonly reason: 'chip' | 'download' | 'boot') {
    super(reason);
  }
}

/** Los trozos que se graban, sin la zona de los ajustes. */
export const programParts = (image: Uint8Array) => [
  { address: 0, data: image.slice(0, SETTINGS.start) },
  { address: SETTINGS.end, data: image.slice(SETTINGS.end) },
];

async function download() {
  try {
    const response = await fetch(PROGRAM_URL);
    const image = new Uint8Array(await response.arrayBuffer());
    if (response.ok && image[0] === IMAGE_MAGIC && image.length > SETTINGS.end) return image;
  } catch {
    // Sin conexión: lo mismo que si no está.
  }
  throw new InstallError('download');
}

/** Graba el programa por el cable y reinicia la placa. `signal` lo corta a medias. */
export async function installProgram(port: BoardPort, onProgress: (percent: number) => void, signal: AbortSignal) {
  // Antes de tocar la placa, todo lo que hace falta.
  const [image, { ESPLoader, Transport }] = await Promise.all([
    download(),
    import('esptool-js').catch(() => Promise.reject(new InstallError('download'))),
  ]);
  signal.throwIfAborted();
  const transport = new Transport(port as ConstructorParameters<typeof Transport>[0]);
  const stop = () => void transport.disconnect().catch(() => {});
  signal.addEventListener('abort', stop);
  try {
    const loader = new ESPLoader({
      transport,
      baudrate: BAUD_RATE,
      romBaudrate: 115_200,
      terminal: { clean() {}, write() {}, writeLine() {} },
    });
    await loader.main();
    if (loader.chip.CHIP_NAME !== 'ESP32-S3' || (await loader.detectFlashSize()) !== '16MB') throw new InstallError('chip');
    const parts = programParts(image);
    const total = parts.reduce((sum, { data }) => sum + data.length, 0);
    await loader.writeFlash({
      fileArray: parts,
      flashMode: 'keep',
      flashFreq: 'keep',
      flashSize: 'keep',
      eraseAll: false,
      compress: true,
      reportProgress: (index, written, size) => {
        const before = parts.slice(0, index).reduce((sum, { data }) => sum + data.length, 0);
        onProgress(Math.floor(((before + (written / size) * parts[index].data.length) / total) * 100));
      },
    });
    // Reinicio a mano: el «hard_reset» de esptool-js 0.7 no llega a activar la señal y la placa no arranca.
    await transport.setDTR(false);
    await transport.setRTS(true);
    await new Promise((resolve) => setTimeout(resolve, 100));
    await transport.setRTS(false);
  } catch (error) {
    if (error instanceof InstallError) throw error;
    console.error(error);
    throw new InstallError('boot');
  } finally {
    signal.removeEventListener('abort', stop);
    if (!signal.aborted) await transport.disconnect().catch(() => {});
  }
}

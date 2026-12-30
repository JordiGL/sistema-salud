import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoardPort } from './board';
import { installProgram, programParts } from './install';

const loader = vi.hoisted(() => ({
  chip: { CHIP_NAME: 'ESP32-S3' },
  main: vi.fn(async () => 'ESP32-S3'),
  detectFlashSize: vi.fn(async () => '16MB'),
  writeFlash: vi.fn(),
}));
const transport = vi.hoisted(() => ({ disconnect: vi.fn(async () => {}), setDTR: vi.fn(async () => {}), setRTS: vi.fn<(on: boolean) => Promise<void>>() }));
vi.mock('esptool-js', () => ({
  ESPLoader: function () { return loader; },
  Transport: function () { return transport; },
}));

const image = new Uint8Array(0x20000).fill(0xe9);
const port = {} as BoardPort;
const signal = () => new AbortController().signal;

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(image)));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  loader.chip.CHIP_NAME = 'ESP32-S3';
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe('installProgram', () => {
  it('no toca donde la placa guarda la wifi y el enlace', () => {
    const table = readFileSync('../esp32-app/particiones.csv', 'utf8');
    const [, start, size] = table.match(/^nvs,\s*data,\s*nvs,\s*(\w+),\s*(\w+)/m)!.map(Number);
    const [first, second] = programParts(image);
    expect(first.address + first.data.length).toBe(start);
    expect(second.address).toBe(start + size);
    expect(second.address + second.data.length).toBe(image.length);
  });

  it('graba, cuenta cuánto lleva y reinicia la placa', async () => {
    loader.writeFlash.mockImplementation(async ({ reportProgress }) => {
      reportProgress(0, 50, 100);
      reportProgress(1, 100, 100);
    });
    const progress = vi.fn();
    await installProgram(port, progress, signal());
    expect(loader.writeFlash.mock.calls[0][0]).toMatchObject({ eraseAll: false });
    expect(progress.mock.calls.map(([percent]) => percent)).toEqual([16, 100]);
    // Se pulsa y se suelta el reinicio, sin pedir el arranque en modo grabación.
    expect(transport.setDTR).toHaveBeenCalledWith(false);
    expect(transport.setRTS.mock.calls.map(([on]) => on)).toEqual([true, false]);
    expect(transport.disconnect).toHaveBeenCalledOnce();
  });

  it('dice por qué no ha podido, sin grabar en una placa que no es', async () => {
    loader.chip.CHIP_NAME = 'ESP32-C3';
    await expect(installProgram(port, vi.fn(), signal())).rejects.toMatchObject({ reason: 'chip' });
    expect(loader.writeFlash).not.toHaveBeenCalled();
    loader.main.mockRejectedValueOnce(new Error('Failed to connect'));
    await expect(installProgram(port, vi.fn(), signal())).rejects.toMatchObject({ reason: 'boot' });
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 502 })));
    await expect(installProgram(port, vi.fn(), signal())).rejects.toMatchObject({ reason: 'download' });
  });
});

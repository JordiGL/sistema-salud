import { describe, it, expect, beforeEach, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { DevicesService, type Device } from './devices.service.js';
import { memoryDeviceRepository } from '../persistence/memory-device.repository.js';
import { memoryHealthRepository } from '../../health/persistence/memory-health.repository.js';
import { memorySettingsRepository } from '../../settings/persistence/memory-settings.repository.js';
import { SettingsService } from '../../settings/business/settings.service.js';
import type { NotificationsService } from '../../notifications/business/notifications.service.js';

const HOUR = 60 * 60_000;

describe('avisos de una base', () => {
  let service: DevicesService;
  let device: Device;
  /** Pulsos de los que se ha avisado: fuera de rango es a partir de 100. */
  let sent: number[];
  const sendToProfile = vi.fn(() => Promise.resolve(1));

  beforeEach(async () => {
    sent = [];
    sendToProfile.mockClear();
    const values = memorySettingsRepository();
    const devices = memoryDeviceRepository();
    const notifications = {
      notifyNewMetric: (_: string, metric: { pulse?: number }) => {
        if (!metric.pulse || metric.pulse < 100) return Promise.resolve(false);
        sent.push(metric.pulse);
        return Promise.resolve(true);
      },
      sendToProfile,
    } as unknown as NotificationsService;
    service = new DevicesService(
      devices as never,
      memoryHealthRepository() as never,
      new SettingsService(values as never),
      values as never,
      notifications,
    );
    await service.create('p1', 'Casa', 'u1');
    device = devices.rows[0];
    device.createdAt = new Date(Date.now() - 24 * HOUR);
  });

  const reading = (pulse: number, ago = 0, extra: object = {}) => ({
    clientId: randomUUID(),
    createdAt: new Date(Date.now() - ago).toISOString(),
    pulse,
    continuous: true,
    alert: true,
    ...extra,
  });

  it('la banda solo avisa con «alert»', async () => {
    await service.receive(device, [reading(130, 0, { alert: false })]);
    expect(sent).toEqual([]);
    await service.receive(device, [reading(131)]);
    expect(sent).toEqual([131]);
  });

  it('de un lote, solo la más reciente fuera de rango', async () => {
    await service.receive(device, [
      reading(120, HOUR),
      reading(70),
      reading(125, 60_000),
    ]);
    expect(sent).toEqual([125]);
  });

  it('nada de lo que tenga más de 2 horas', async () => {
    await service.receive(device, [reading(130, 3 * HOUR)]);
    expect(sent).toEqual([]);
  });

  it('deja pasar el tiempo elegido entre avisos', async () => {
    vi.useFakeTimers({ now: Date.now() });
    await service.receive(device, [reading(130)]);
    vi.advanceTimersByTime(HOUR);
    await service.receive(device, [reading(131)]);
    expect(sent).toEqual([130]);
    vi.advanceTimersByTime(HOUR + 1000);
    await service.receive(device, [reading(132)]);
    expect(sent).toEqual([130, 132]);
    vi.useRealTimers();
  });

  it('la pausa no calla un empeoramiento a alerta, pero solo una vez', async () => {
    await service.receive(device, [reading(110)]);
    await service.receive(device, [reading(111)]);
    await service.receive(device, [reading(130)]);
    await service.receive(device, [reading(131)]);
    expect(sent).toEqual([110, 130]);
  });

  it('en pausa, la banda no avisa; un tensiómetro sí', async () => {
    await service.pause('p1', device.id, true);
    await service.receive(device, [
      reading(130),
      reading(140, 0, { continuous: false, alert: undefined }),
    ]);
    expect(sent).toEqual([140]);
  });

  it('reenviar lo ya guardado no vuelve a avisar', async () => {
    const one = reading(130, 0, { continuous: false });
    await service.receive(device, [one]);
    await service.receive(device, [one]);
    expect(sent).toEqual([130]);
  });

  it('avisa de la batería una sola vez, al bajar del 15 %', async () => {
    await service.heartbeat(device, { battery: 40 });
    expect(sendToProfile).not.toHaveBeenCalled();
    await service.heartbeat(device, { battery: 14 });
    await service.heartbeat(device, { battery: 13 });
    expect(sendToProfile).toHaveBeenCalledTimes(1);
  });

  it('se elige entre las bandas que ve, y la elegida llega en el aviso de la base', async () => {
    const seen = { address: 'AA:BB', name: 'TICKR 1' };
    const reply = await service.heartbeat(device, { nearby: [seen] });
    expect(reply.band).toBeNull();

    await expect(
      service.chooseBand('p1', device.id, { address: 'CC:DD' }),
    ).rejects.toThrow('UNKNOWN_BAND');
    await expect(
      service.chooseBand('otro', device.id, { address: 'AA:BB' }),
    ).rejects.toThrow('Base no encontrada');

    await service.chooseBand('p1', device.id, { address: 'AA:BB' });
    expect((await service.heartbeat(device, {})).band).toEqual(seen);
    const [listed] = await service.list('p1');
    expect(listed.nearby?.devices).toEqual([seen]);

    await service.chooseBand('p1', device.id, { address: null });
    expect((await service.config(device)).band).toBeNull();
  });

  it('se puede escribir a mano una banda que la base aún no ve', async () => {
    await service.chooseBand('p1', device.id, { name: ' 5581 ' });
    const [listed] = await service.list('p1');
    expect(listed.band).toEqual({ address: '', name: '5581' });
  });
});

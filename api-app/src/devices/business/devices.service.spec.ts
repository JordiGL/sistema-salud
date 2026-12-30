import { describe, it, expect, beforeEach, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import {
  DevicesService,
  wifiPassword,
  type Device,
} from './devices.service.js';
import { hashDeviceToken } from './device-token.js';
import { memoryDeviceRepository } from '../persistence/memory-device.repository.js';
import { memoryHealthRepository } from '../../health/persistence/memory-health.repository.js';
import { memorySettingsRepository } from '../../settings/persistence/memory-settings.repository.js';
import { SettingsService } from '../../settings/business/settings.service.js';
import type { NotificationsService } from '../../notifications/business/notifications.service.js';

const HOUR = 60 * 60_000;

describe('avisos de una base', () => {
  let service: DevicesService;
  let settings: SettingsService;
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
    settings = new SettingsService(values as never);
    service = new DevicesService(
      devices as never,
      memoryHealthRepository() as never,
      settings,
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

  it('dos bases del mismo perfil no se llaman igual', async () => {
    await expect(service.createPairing('p1', ' casa ', 'u1')).rejects.toThrow(
      'NAME_IN_USE',
    );
    await expect(service.create('p1', 'Casa', 'u1')).rejects.toThrow(
      'NAME_IN_USE',
    );
    // En otro perfil, sí; y volver a enlazar la misma no cuenta como repetir.
    await service.create('p2', 'Casa', 'u1');
    await service.relink('p1', device.id, 'u1');

    const { device: other } = await service.create('p1', 'Salón', 'u1');
    await expect(service.rename('p1', other.id, 'CASA')).rejects.toThrow(
      'NAME_IN_USE',
    );
    await service.rename('p1', device.id, 'casa');
    expect(device.name).toBe('casa');

    // Al revocarla, su nombre queda libre.
    await service.revoke('p1', device.id);
    await service.rename('p1', other.id, 'Casa');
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

  it('la web pide cambiar la wifi y la base lo recibe un rato, con el código solo para quien edita', async () => {
    expect((await service.config(device)).wifiRequest).toBeNull();
    await expect(service.requestWifi('otro', device.id)).rejects.toThrow(
      'Base no encontrada',
    );
    const first = await service.requestWifi('p1', device.id);
    const { wifiRequest, wifiCode } = await service.config(device);
    expect(wifiRequest).toBe(first.at);
    // Siempre el de la base: es el que sabe también sin internet.
    const code = device.tokenHash.slice(0, 6).toUpperCase();
    expect(wifiCode).toBe(code);
    expect((await service.config(device)).wifiRequest).toBe(wifiRequest);
    // Pedirlo otra vez no cambia el código.
    const second = await service.requestWifi('p1', device.id);
    expect((await service.config(device)).wifiCode).toBe(code);
    expect((await service.list('p1', true))[0].wifiRequest).toEqual(second);
    expect((await service.list('p1', false))[0]).not.toHaveProperty(
      'wifiRequest',
    );

    vi.useFakeTimers({ now: Date.now() + 31 * 60_000 });
    expect((await service.config(device)).wifiRequest).toBeNull();
    expect((await service.config(device)).wifiCode).toBeNull();
    expect((await service.list('p1', true))[0].wifiRequest).toBeNull();
    vi.useRealTimers();

    const [editor] = await service.list('p1', true);
    expect(editor.wifiCode).toBe(code);
    const [viewer] = await service.list('p1', false);
    expect(viewer).not.toHaveProperty('wifiCode');
  });

  it('la contraseña de su red se enseña cuando la base dice que la lleva, y es la que ella calcula', async () => {
    // El mismo ejemplo que en base-app, tests/test_wifi.py.
    expect(wifiPassword(hashDeviceToken('vtl_ejemplo'))).toBe('psfauebtzqcx');
    const shown = async () =>
      (await service.list('p1', true))[0] as { wifiCode?: string };
    expect((await shown()).wifiCode).toMatch(/^[0-9A-F]{6}$/);
    await service.heartbeat(device, { software: { wifiPassword: true } });
    expect((await shown()).wifiCode).toBe(wifiPassword(device.tokenHash));
    // Las que tienen una fija dicen cuál es, y esa manda.
    await service.heartbeat(device, {
      software: { networkPassword: 'abcdefghjkmn' },
    });
    expect((await shown()).wifiCode).toBe('abcdefghjkmn');
  });

  it('dos códigos con el mismo nombre no crean dos bases que se llamen igual', async () => {
    const codes = [
      await service.createPairing('p1', 'Cocina', 'u1'),
      await service.createPairing('p1', 'cocina', 'u1'),
    ];
    for (const { code } of codes) await service.pair(code);
    const names = (await service.list('p1', true)).map((d) => d.name);
    expect(names).toContain('Cocina');
    expect(names).toContain('cocina 2');
  });

  it('los cambios de varias bases a la vez no se pisan', async () => {
    const { device: other } = await service.create('p1', 'Otra', 'u1');
    await Promise.all([
      service.requestCommand('p1', device.id, 'restart'),
      service.requestCommand('p1', other.id, 'update'),
      service.setAutoUpdate('p1', device.id, true),
      service.setAutoUpdate('p1', other.id, true),
    ]);
    const all = await service.list('p1', true);
    expect(all.map((d) => 'command' in d && d.command?.kind).sort()).toEqual([
      'restart',
      'update',
    ]);
    expect(all.every((d) => 'autoUpdate' in d && d.autoUpdate)).toBe(true);
    await service.setAutoUpdate('p1', other.id, false);
    expect(
      (await service.list('p1', true)).filter(
        (d) => 'autoUpdate' in d && d.autoUpdate,
      ),
    ).toHaveLength(1);
  });

  it('guarda la batería de cada dispositivo y avisa una vez al bajar del 15 %', async () => {
    const seen = [band, cuff];
    await service.heartbeat(device, { nearby: seen });
    await service.addPeripheral('p1', device.id, { address: 'AA:BB' });
    await service.addPeripheral('p1', device.id, { address: 'CC:DD' });
    const levels = (a: number, b: number) => [
      { address: 'AA:BB', name: 'TICKR 1', level: a },
      { address: 'CC:DD', name: 'BP 7', level: b },
    ];
    await service.heartbeat(device, { batteries: levels(40, 90) });
    expect(
      (await service.list('p1', true))[0].peripherals.map((p) => p.battery),
    ).toEqual([40, 90]);
    expect(sendToProfile).not.toHaveBeenCalled();

    await service.heartbeat(device, { batteries: levels(14, 90) });
    await service.heartbeat(device, { batteries: levels(13, 90) });
    expect(sendToProfile).toHaveBeenCalledTimes(1);
    // Otro dispositivo que no se ha añadido no se guarda.
    await service.heartbeat(device, {
      batteries: [{ address: 'ZZ', name: 'Otro', level: 5 }],
    });
    expect(sendToProfile).toHaveBeenCalledTimes(1);
    expect((await service.list('p1', true))[0].peripherals).toHaveLength(2);
  });

  const band = { type: 'heart' as const, address: 'AA:BB', name: 'TICKR 1' };
  const cuff = {
    type: 'blood_pressure' as const,
    address: 'CC:DD',
    name: 'BP 7',
  };
  const added = async () => (await service.list('p1', true))[0].peripherals;

  it('se añaden varios de los que ve y llegan en el aviso de la base', async () => {
    await service.heartbeat(device, { nearby: [band, cuff] });
    await expect(
      service.addPeripheral('p1', device.id, { address: 'EE:FF' }),
    ).rejects.toThrow('UNKNOWN_PERIPHERAL');
    await expect(
      service.addPeripheral('otro', device.id, { address: 'AA:BB' }),
    ).rejects.toThrow('Base no encontrada');

    await service.addPeripheral('p1', device.id, { address: 'AA:BB' });
    await service.addPeripheral('p1', device.id, { address: 'CC:DD' });
    const reply = await service.heartbeat(device, {});
    expect(reply.peripherals).toEqual([band, cuff]);
  });

  it('uno escrito a mano toma su tipo cuando la base lo ve', async () => {
    await service.addPeripheral('p1', device.id, { name: ' bp ' });
    expect(await added()).toEqual([
      expect.objectContaining({ type: null, address: '', name: 'bp' }),
    ]);
    const reply = await service.heartbeat(device, { nearby: [cuff] });
    expect(reply.peripherals[0].type).toBe('blood_pressure');
  });

  it('una base sin actualizar envía solo bandas, sin tipo', async () => {
    const { address, name } = band;
    await service.heartbeat(device, { nearby: [{ address, name }] });
    expect((await service.list('p1', true))[0].nearby?.devices).toEqual([band]);
  });

  it('un aparato en pausa no avisa; los demás sí', async () => {
    await service.heartbeat(device, { nearby: [band, cuff] });
    await service.addPeripheral('p1', device.id, { address: 'CC:DD' });
    const [{ id }] = await added();
    await service.pausePeripheral('p1', device.id, id, true);
    await service.receive(device, [
      reading(140, 0, {
        continuous: false,
        alert: undefined,
        address: 'CC:DD',
      }),
      reading(130, 60_000, { address: 'AA:BB', sourceName: 'TICKR 1' }),
    ]);
    expect(sent).toEqual([130]);
  });
  it('una glucosa de la base se guarda en values si el perfil la lleva; si no, se rechaza', async () => {
    const glucose = {
      clientId: randomUUID(),
      createdAt: new Date().toISOString(),
      values: { glucose: 104 },
    };
    const off = await service.receive(device, [glucose]);
    expect(off.rejected[0].reason).toContain('MEASURE_DISABLED');

    await settings.updateMeasures('p1', ['pulse', 'glucose']);
    const on = await service.receive(device, [glucose]);
    expect(on.accepted).toEqual([glucose.clientId]);

    const bad = await service.receive(device, [
      { ...glucose, clientId: randomUUID(), values: { glucose: 5 } },
    ]);
    expect(bad.rejected[0].reason).toBe('INVALID: values');
  });
});

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { HealthService } from './health.service.js';
import type { HealthRepository } from '../persistence/health.repository.js';
import type { SettingsService } from '../../settings/business/settings.service.js';
import { MEASURES } from '../../settings/business/measures.js';
import type { NotificationsService } from '../../notifications/business/notifications.service.js';

const P = 'perfil-1';

describe('HealthService', () => {
  let repository: Record<string, ReturnType<typeof vi.fn>>;
  let notifyNewMetric: ReturnType<typeof vi.fn>;
  let service: HealthService;

  beforeEach(() => {
    repository = {
      createMetric: vi.fn((_profileId: string, data: object) =>
        Promise.resolve({ id: 'm1', createdAt: new Date(), ...data }),
      ),
      findAllMetrics: vi.fn().mockResolvedValue([]),
      findMetric: vi.fn().mockResolvedValue(null),
      updateMetric: vi.fn().mockResolvedValue({}),
      deleteMetric: vi.fn().mockResolvedValue({}),
      createEvent: vi.fn().mockResolvedValue({}),
      findEvent: vi.fn().mockResolvedValue(null),
      findAllEvents: vi.fn().mockResolvedValue([]),
      updateEvent: vi.fn().mockResolvedValue({}),
      deleteEvent: vi.fn().mockResolvedValue({}),
    };
    notifyNewMetric = vi.fn().mockResolvedValue(undefined);
    service = new HealthService(
      repository as unknown as HealthRepository,
      { notifyNewMetric } as unknown as NotificationsService,
      {
        getMeasures: () => Promise.resolve([...MEASURES]),
        getCustomOptions: () =>
          Promise.resolve({
            event: [{ id: 'custom:aaaaaaaa', name: 'Mareo', archived: false }],
            context: [],
            location: [],
          }),
      } as unknown as SettingsService,
    );
  });

  afterEach(() => vi.useRealTimers());

  describe('opciones propias', () => {
    it('acepta un tipo de evento propio del perfil', async () => {
      await service.recordEvent(P, { type: 'custom:aaaaaaaa' });
      expect(repository.createEvent).toHaveBeenCalled();
    });

    it('rechaza un tipo de evento desconocido', async () => {
      await expect(
        service.recordEvent(P, { type: 'custom:bbbbbbbb' }),
      ).rejects.toThrow(BadRequestException);
      expect(repository.createEvent).not.toHaveBeenCalled();
    });
  });

  describe('recordHealthData', () => {
    it('rechaza una tensión con la sistólica menor que la diastólica', async () => {
      await expect(
        service.recordHealthData(P, { bloodPressure: '70/120' }),
      ).rejects.toThrow(BadRequestException);
      expect(repository.createMetric).not.toHaveBeenCalled();
    });

    it('acepta una tensión normal y avisa a las notificaciones antes de responder', async () => {
      const created = await service.recordHealthData(P, {
        bloodPressure: '120/80',
        pulse: 70,
      });
      expect(created).toMatchObject({ id: 'm1', bloodPressure: '120/80' });
      expect(notifyNewMetric).toHaveBeenCalledWith(
        P,
        created,
        expect.any(Function),
      );
    });

    it('la carga de todos los registros para las notificaciones usa el repositorio', async () => {
      await service.recordHealthData(P, { pulse: 70 });
      const loadAll = notifyNewMetric.mock.calls[0][2] as () => unknown;
      await loadAll();
      expect(repository.findAllMetrics).toHaveBeenCalledWith(P);
    });

    it('guarda la fecha enviada (registros hechos sin conexión)', async () => {
      await service.recordHealthData(P, {
        pulse: 70,
        createdAt: '2026-11-20T08:00:00.000Z',
      });
      expect(repository.createMetric).toHaveBeenCalledWith(
        P,
        expect.objectContaining({ createdAt: '2026-11-20T08:00:00.000Z' }),
      );
    });

    it('un fallo de las notificaciones no impide guardar (notifyNewMetric nunca lanza)', async () => {
      notifyNewMetric.mockResolvedValue(undefined);
      await expect(
        service.recordHealthData(P, { pulse: 200 }),
      ).resolves.toMatchObject({ id: 'm1' });
    });
  });

  it('busca y guarda siempre en el perfil indicado', async () => {
    await service.recordHealthData(P, { pulse: 70, clientId: 'c1' });
    expect(repository.findMetric).toHaveBeenCalledWith(P, 'c1');
    await service.removeHealthData(P, 'm1');
    expect(repository.deleteMetric).toHaveBeenCalledWith(P, 'm1');
    await service.removeEvent(P, 'e1');
    expect(repository.deleteEvent).toHaveBeenCalledWith(P, 'e1');
    await service.getEvents(P, {});
    expect(repository.findAllEvents).toHaveBeenCalledWith(P, {
      startDate: undefined,
    });
  });

  describe('origen de la medición', () => {
    const measured = {
      id: 'm1',
      pulse: 70,
      source: 'bluetooth',
      sourceName: 'H6M 123',
    };

    it('guarda el aparato Bluetooth', async () => {
      await service.recordHealthData(P, {
        pulse: 70,
        source: 'bluetooth',
        sourceName: 'H6M 123',
      });
      expect(repository.createMetric).toHaveBeenCalledWith(P, {
        pulse: 70,
        source: 'bluetooth',
        sourceName: 'H6M 123',
        createdById: null,
      });
    });

    it('a mano no guarda ningún nombre de aparato', async () => {
      await service.recordHealthData(P, {
        pulse: 70,
        source: 'manual',
        sourceName: 'H6M 123',
      });
      expect(repository.createMetric).toHaveBeenCalledWith(P, {
        pulse: 70,
        createdById: null,
      });
    });

    it('al corregir un valor pasa a manual', async () => {
      repository.findMetric.mockResolvedValue(measured);
      await service.updateHealthData(P, 'm1', { pulse: 72 });
      expect(repository.updateMetric).toHaveBeenCalledWith(P, 'm1', {
        pulse: 72,
        source: 'manual',
        sourceName: null,
        sources: null,
      });
    });

    it('guarda qué aparato midió cada valor', async () => {
      const entry = {
        pulse: 70,
        spo2: 97,
        source: 'bluetooth',
        sourceName: 'Oxi',
        sources: { spo2: 'Oxi' },
      };
      await service.recordHealthData(P, { ...entry });
      expect(repository.createMetric).toHaveBeenCalledWith(P, {
        ...entry,
        createdById: null,
      });
    });

    it.each([
      ['de una medida que el registro no lleva', { spo2: 'Oxi' }],
      ['sin nombre', { pulse: ' ' }],
      ['con un nombre demasiado largo', { pulse: 'a'.repeat(61) }],
      ['con algo que no es texto', { pulse: 3 as unknown as string }],
    ])('rechaza un origen %s', async (_, sources) => {
      await expect(
        service.recordHealthData(P, {
          pulse: 70,
          source: 'bluetooth',
          sources,
        }),
      ).rejects.toThrow('INVALID_SOURCES');
    });

    it('al corregir un valor, los demás conservan su aparato', async () => {
      repository.findMetric.mockResolvedValue({
        ...measured,
        bloodPressure: '118/76',
        spo2: 97,
        sourceName: 'Omron, Oxi',
        sources: { bloodPressure: 'Omron', pulse: 'Omron', spo2: 'Oxi' },
      });
      await service.updateHealthData(P, 'm1', { spo2: 95 });
      expect(repository.updateMetric).toHaveBeenCalledWith(P, 'm1', {
        spo2: 95,
        sourceName: 'Omron',
        sources: { bloodPressure: 'Omron', pulse: 'Omron' },
      });
    });

    it('de una base viene todo: lo que se añade después no es suyo', async () => {
      repository.findMetric.mockResolvedValue({
        ...measured,
        source: 'device',
      });
      await service.updateHealthData(P, 'm1', { spo2: 95 });
      expect(repository.updateMetric).toHaveBeenCalledWith(P, 'm1', {
        spo2: 95,
        sourceName: 'H6M 123',
        sources: { pulse: 'H6M 123' },
      });
    });

    it('sin cambiar valores conserva el origen, y no se puede cambiar desde fuera', async () => {
      repository.findMetric.mockResolvedValue(measured);
      await service.updateHealthData(P, 'm1', {
        pulse: 70,
        notes: 'ok',
        source: 'bluetooth',
        sourceName: 'otro',
        sources: { pulse: 'otro' },
      });
      expect(repository.updateMetric).toHaveBeenCalledWith(P, 'm1', {
        pulse: 70,
        notes: 'ok',
      });
    });
  });

  describe('reenvío con el mismo clientId', () => {
    const clientId = '3f2b8c1e-9d4a-4c6b-8f1a-2e7d5b9c0a11';

    it('guarda el registro con ese identificador', async () => {
      await service.recordHealthData(P, { pulse: 70, clientId });
      expect(repository.createMetric).toHaveBeenCalledWith(P, {
        pulse: 70,
        id: clientId,
        createdById: null,
      });
    });

    it('si ya existe lo devuelve, sin duplicar ni volver a avisar', async () => {
      const saved = { id: clientId, pulse: 70 };
      repository.findMetric.mockResolvedValue(saved);
      await expect(
        service.recordHealthData(P, { pulse: 70, clientId }),
      ).resolves.toBe(saved);
      expect(repository.createMetric).not.toHaveBeenCalled();
      expect(notifyNewMetric).not.toHaveBeenCalled();
    });

    it('lo mismo con los eventos', async () => {
      const saved = { id: clientId, type: 'OTHER' };
      repository.findEvent.mockResolvedValue(saved);
      await expect(
        service.recordEvent(P, { type: 'OTHER', clientId }),
      ).resolves.toBe(saved);
      expect(repository.createEvent).not.toHaveBeenCalled();
    });
  });

  describe('updateHealthData sin valores', () => {
    const nulls = (...fields: string[]) =>
      Object.fromEntries(fields.map((f) => [f, null])) as object;

    it('rechaza borrar la única medición del registro', async () => {
      repository.findMetric.mockResolvedValue({ id: 'm1', pulse: 70 });
      await expect(
        service.updateHealthData(P, 'm1', nulls('pulse')),
      ).rejects.toThrow(BadRequestException);
      expect(repository.updateMetric).not.toHaveBeenCalled();
    });

    it('permite borrar un valor si queda otro guardado', async () => {
      repository.findMetric.mockResolvedValue({
        id: 'm1',
        pulse: 70,
        weight: 60,
      });
      await service.updateHealthData(P, 'm1', nulls('pulse'));
      expect(repository.updateMetric).toHaveBeenCalled();
    });

    it('permite cambiar un valor por otro', async () => {
      repository.findMetric.mockResolvedValue({ id: 'm1', pulse: 70 });
      await service.updateHealthData(P, 'm1', {
        ...nulls('pulse'),
        weight: 60,
      });
      expect(repository.updateMetric).toHaveBeenCalled();
    });
  });

  describe('getHistory', () => {
    it('recorta las mediciones de una base a los días pedidos', async () => {
      await service.getHistory(P, { deviceDays: 90 });
      const { deviceSince, startDate } = repository.findAllMetrics.mock
        .calls[0][1] as { deviceSince: Date; startDate?: Date };
      expect(startDate).toBeUndefined();
      expect(
        Math.round((Date.now() - deviceSince.getTime()) / 86_400_000),
      ).toBe(90);
    });

    it.each([
      ['7d', 7],
      ['15d', 15],
      ['30d', 30],
    ] as const)('%s filtra desde hace %i días', async (range, days) => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));
      await service.getHistory(P, { range, context: 'rest' });
      const { startDate, context } = repository.findAllMetrics.mock
        .calls[0][1] as { startDate: Date; context: string };
      const expected = new Date('2026-12-01T12:00:00Z');
      expected.setDate(expected.getDate() - days);
      expect(startDate).toEqual(expected);
      expect(context).toBe('rest');
    });

    it('all no pone fecha de inicio', async () => {
      await service.getHistory(P, { range: 'all' });
      expect(repository.findAllMetrics).toHaveBeenCalledWith(P, {
        startDate: undefined,
        context: undefined,
        location: undefined,
      });
    });
  });

  describe('updateHealthData', () => {
    it('convierte la fecha a Date y no la toca si no viene', async () => {
      await service.updateHealthData(P, 'm1', {
        pulse: 80,
        createdAt: '2026-11-20T08:00:00.000Z',
      });
      expect(repository.updateMetric).toHaveBeenCalledWith(P, 'm1', {
        pulse: 80,
        createdAt: new Date('2026-11-20T08:00:00.000Z'),
      });

      await service.updateHealthData(P, 'm1', { pulse: 81 });
      expect(repository.updateMetric).toHaveBeenLastCalledWith(P, 'm1', {
        pulse: 81,
      });
    });
  });

  describe('eventos', () => {
    it('sin fecha usa la de ahora', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));
      await service.recordEvent(P, { type: 'CHEMOTHERAPY' });
      expect(repository.createEvent).toHaveBeenCalledWith(P, {
        createdById: null,
        type: 'CHEMOTHERAPY',
        notes: undefined,
        date: new Date('2026-12-01T12:00:00Z'),
      });
    });

    it('con fecha la convierte a Date', async () => {
      await service.recordEvent(P, {
        type: 'HOSPITALIZATION',
        date: '2026-11-01',
      });
      expect(repository.createEvent).toHaveBeenCalledWith(
        P,
        expect.objectContaining({ date: new Date('2026-11-01') }),
      );
    });
  });
});

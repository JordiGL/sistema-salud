import { Injectable, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { Device } from '../../generated/prisma/client.js';
import { HealthRepository } from '../../health/persistence/health.repository.js';
import { SettingsRepository } from '../../settings/persistence/settings.repository.js';
import { SettingsService } from '../../settings/business/settings.service.js';
import {
  disabledWithValue,
  type Measure,
} from '../../settings/business/measures.js';
import { DeviceRepository } from '../persistence/device.repository.js';
import { DeviceMetricDto } from '../presentation/dtos/device.dto.js';
import {
  DEFAULT_DEVICE_OPTIONS,
  parseDeviceOptions,
  type DeviceOptions,
} from './device-options.js';
import { hashDeviceToken, newDeviceToken } from './device-token.js';

const OPTIONS_KEY = 'device_options';
const PAUSE_KEY = 'device_alert_pause';
/** Margen para el reloj de la base. */
const CLOCK_MARGIN_MS = 5 * 60_000;

export interface BatchResult {
  accepted: string[];
  rejected: { clientId: string | null; reason: string }[];
}

/** Lo que ve la web de una base (nunca el hash del token). */
const publicDevice = (d: Device) => ({
  id: d.id,
  name: d.name,
  createdAt: d.createdAt,
  lastSeenAt: d.lastSeenAt,
  lastReadingAt: d.lastReadingAt,
  battery: d.battery,
});

@Injectable()
export class DevicesService {
  constructor(
    private readonly devices: DeviceRepository,
    private readonly metrics: HealthRepository,
    private readonly settings: SettingsService,
    private readonly values: SettingsRepository,
  ) {}

  // --- DESDE LA WEB ---

  async list(profileId: string) {
    return (await this.devices.findByProfile(profileId)).map(publicDevice);
  }

  /** El token solo se devuelve aquí: después ya no se puede recuperar. */
  async create(profileId: string, name: string, userId: string) {
    const token = newDeviceToken();
    const device = await this.devices.create({
      profileId,
      name: name.trim(),
      tokenHash: hashDeviceToken(token),
      createdById: userId,
    });
    return { device: publicDevice(device), token };
  }

  async rename(profileId: string, id: string, name: string) {
    await this.change(profileId, id, { name: name.trim() });
  }

  async revoke(profileId: string, id: string) {
    await this.change(profileId, id, { revokedAt: new Date() });
  }

  private async change(
    profileId: string,
    id: string,
    data: { name?: string; revokedAt?: Date },
  ) {
    if (!(await this.devices.update(profileId, id, data))) {
      throw new NotFoundException('Base no encontrada');
    }
  }

  async getOptions(profileId: string): Promise<DeviceOptions> {
    const stored = await this.values.getValue(profileId, OPTIONS_KEY);
    if (stored === null) return DEFAULT_DEVICE_OPTIONS;
    try {
      return parseDeviceOptions(stored);
    } catch {
      return DEFAULT_DEVICE_OPTIONS;
    }
  }

  async updateOptions(
    profileId: string,
    input: unknown,
  ): Promise<DeviceOptions> {
    const options = parseDeviceOptions(input);
    await this.values.setValue(profileId, OPTIONS_KEY, options);
    return options;
  }

  /** Hasta cuándo están en pausa los avisos de las bases (null: no lo están). */
  async getPause(profileId: string): Promise<{ until: string | null }> {
    const stored = (await this.values.getValue(profileId, PAUSE_KEY)) as {
      until: string | null;
    } | null;
    const until = stored?.until;
    return { until: until && Date.parse(until) > Date.now() ? until : null };
  }

  async pause(profileId: string, minutes: number) {
    const until = minutes
      ? new Date(Date.now() + minutes * 60_000).toISOString()
      : null;
    await this.values.setValue(profileId, PAUSE_KEY, { until });
    return { until };
  }

  // --- DESDE LA BASE ---

  /** Lo que la base necesita para vigilar: nada del historial. */
  async config({ profileId }: Device) {
    const [thresholds, measures, options] = await Promise.all([
      this.settings.getThresholds(profileId),
      this.settings.getMeasures(profileId),
      this.getOptions(profileId),
    ]);
    return { thresholds, measures, options };
  }

  async heartbeat(
    device: Device,
    status: { lastReadingAt?: string; battery?: number },
  ) {
    await this.devices.saveStatus(device.id, {
      lastSeenAt: new Date(),
      ...(status.lastReadingAt
        ? { lastReadingAt: new Date(status.lastReadingAt) }
        : {}),
      ...(status.battery !== undefined ? { battery: status.battery } : {}),
    });
  }

  /**
   * Guarda un lote. Cada medición se acepta (guardada o ya lo estaba) o se rechaza para
   * siempre; un fallo del servidor hace fallar la petición y la base lo reintenta todo.
   * De momento no avisa al móvil: eso es la fase 2 de MEJORAS-11.
   */
  async receive(device: Device, items: object[]): Promise<BatchResult> {
    const enabled = await this.settings.getMeasures(device.profileId);
    const result: BatchResult = { accepted: [], rejected: [] };

    for (const item of items) {
      const dto = plainToInstance(DeviceMetricDto, item);
      const reason = await this.reasonToReject(device, dto, enabled);
      if (reason) {
        result.rejected.push({
          clientId: typeof dto.clientId === 'string' ? dto.clientId : null,
          reason,
        });
        continue;
      }
      if (!(await this.metrics.findMetric(device.profileId, dto.clientId))) {
        await this.metrics.createMetric(device.profileId, {
          id: dto.clientId,
          createdAt: new Date(dto.createdAt),
          bloodPressure: dto.bloodPressure,
          pulse: dto.pulse,
          spo2: dto.spo2,
          weight: dto.weight,
          source: 'device',
          sourceName: dto.sourceName,
          deviceId: device.id,
        });
      }
      result.accepted.push(dto.clientId);
    }

    await this.devices.saveStatus(device.id, { lastSeenAt: new Date() });
    return result;
  }

  private async reasonToReject(
    device: Device,
    dto: DeviceMetricDto,
    enabled: readonly Measure[],
  ): Promise<string | null> {
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    if (errors.length) return `INVALID: ${errors[0].property}`;

    const at = Date.parse(dto.createdAt);
    if (at > Date.now() + CLOCK_MARGIN_MS) return 'FUTURE_DATE';
    if (at < device.createdAt.getTime() - CLOCK_MARGIN_MS) return 'TOO_OLD';

    const values = [dto.bloodPressure, dto.pulse, dto.spo2, dto.weight];
    if (values.every((v) => v === undefined || v === null)) return 'NO_VALUES';
    const [sys, dia] = (dto.bloodPressure ?? '').split('/').map(Number);
    if (dto.bloodPressure && sys < dia) return 'INVALID: bloodPressure';

    const disabled = disabledWithValue(dto, enabled);
    return disabled.length ? `MEASURE_DISABLED: ${disabled.join(', ')}` : null;
  }
}

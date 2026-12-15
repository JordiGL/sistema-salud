import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { HealthRepository } from '../../health/persistence/health.repository.js';
import { SettingsRepository } from '../../settings/persistence/settings.repository.js';
import { SettingsService } from '../../settings/business/settings.service.js';
import {
  disabledWithValue,
  type Measure,
} from '../../settings/business/measures.js';
import {
  DeviceRepository,
  type Device,
  type Nearby,
  type Peripheral,
} from '../persistence/device.repository.js';
import { DeviceMetricDto } from './device-metric.js';
import { rangeStatus } from '../../settings/business/metric-status.js';
import { NotificationsService } from '../../notifications/business/notifications.service.js';
import { buildBatteryMessage } from '../../notifications/business/notification-message.js';
import {
  DEFAULT_DEVICE_OPTIONS,
  parseDeviceOptions,
  type DeviceOptions,
} from './device-options.js';
import { hashDeviceToken, newDeviceToken } from './device-token.js';

export type { Device };

const OPTIONS_KEY = 'device_options';
const PAUSE_KEY = 'device_alert_pause';
/** Cuándo se avisó por última vez del pulso de la banda. */
const LAST_ALERT_KEY = 'device_last_alert';
/** Más antiguas que esto (la base estuvo sin internet), ya no avisan. */
const STALE_MS = 2 * 60 * 60_000;
const LOW_BATTERY = 15;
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
  nearby: d.nearby as Nearby | null,
  band: d.band as Peripheral | null,
});

@Injectable()
export class DevicesService {
  constructor(
    private readonly devices: DeviceRepository,
    private readonly metrics: HealthRepository,
    private readonly settings: SettingsService,
    private readonly values: SettingsRepository,
    private readonly notifications: NotificationsService,
  ) {}

  // --- DESDE LA WEB ---

  async list(profileId: string) {
    const paused = await this.pausedDevices(profileId);
    return (await this.devices.findByProfile(profileId)).map((d) => ({
      ...publicDevice(d),
      paused: paused.includes(d.id),
    }));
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
    return { device: { ...publicDevice(device), paused: false }, token };
  }

  async rename(profileId: string, id: string, name: string) {
    await this.change(profileId, id, { name: name.trim() });
  }

  async revoke(profileId: string, id: string) {
    await this.change(profileId, id, { revokedAt: new Date() });
  }

  /**
   * Elige la banda de una base: una de las que ve (`address`), una escrita a mano (`name`:
   * parte de su nombre o su código) o, con `address` null, la primera que aparezca.
   */
  async chooseBand(
    profileId: string,
    id: string,
    { address, name }: { address?: string | null; name?: string },
  ) {
    const device = (await this.devices.findByProfile(profileId)).find(
      (d) => d.id === id,
    );
    if (!device) throw new NotFoundException('Base no encontrada');
    let band: Peripheral | null = null;
    if (name?.trim()) {
      band = { address: '', name: name.trim() };
    } else if (address) {
      // El nombre es el que ha enviado la base, no lo que diga la petición.
      const seen = (device.nearby as Nearby | null)?.devices ?? [];
      band = seen.find((d) => d.address === address) ?? null;
      if (!band) throw new BadRequestException('UNKNOWN_BAND');
    }
    await this.devices.setBand(device.id, band);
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

  /** Bases del perfil con los avisos de su banda en pausa. */
  private async pausedDevices(profileId: string): Promise<string[]> {
    const stored = (await this.values.getValue(profileId, PAUSE_KEY)) as {
      devices?: string[];
    } | null;
    return stored?.devices ?? [];
  }

  /** Pausa los avisos de la banda de una base, hasta que se quite. */
  async pause(profileId: string, id: string, paused: boolean) {
    const devices = await this.devices.findByProfile(profileId);
    if (!devices.some((d) => d.id === id)) {
      throw new NotFoundException('Base no encontrada');
    }
    const others = (await this.pausedDevices(profileId)).filter(
      (d) => d !== id,
    );
    await this.values.setValue(profileId, PAUSE_KEY, {
      devices: paused ? [...others, id] : others,
    });
  }

  // --- DESDE LA BASE ---

  /** La base activa de ese token, o null. */
  authenticate(token: string): Promise<Device | null> {
    return this.devices.findActiveByTokenHash(hashDeviceToken(token));
  }

  /** Lo que la base necesita para vigilar: nada del historial. */
  async config({ profileId, band }: Device) {
    const [thresholds, measures, options] = await Promise.all([
      this.settings.getThresholds(profileId),
      this.settings.getMeasures(profileId),
      this.getOptions(profileId),
    ]);
    return { thresholds, measures, options, band: band as Peripheral | null };
  }

  async heartbeat(
    device: Device,
    status: {
      lastReadingAt?: string;
      battery?: number;
      nearby?: Peripheral[];
    },
  ) {
    // Antes de guardar: hace falta la batería anterior.
    const wasFine = device.battery === null || device.battery > LOW_BATTERY;
    await this.devices.saveStatus(device.id, {
      lastSeenAt: new Date(),
      ...(status.lastReadingAt
        ? { lastReadingAt: new Date(status.lastReadingAt) }
        : {}),
      ...(status.battery !== undefined ? { battery: status.battery } : {}),
      ...(status.nearby
        ? {
            nearby: {
              at: new Date().toISOString(),
              devices: status.nearby.map(({ address, name }) => ({
                address,
                name,
              })),
            },
          }
        : {}),
    });
    // Una sola vez, al bajar del límite.
    const { battery } = status;
    if (battery !== undefined && battery <= LOW_BATTERY && wasFine) {
      await this.notifications.sendToProfile(
        device.profileId,
        'alerts',
        (locale, profile) => buildBatteryMessage(battery, locale, profile),
      );
    }
    // La configuración va en la respuesta: así lo que se cambia en la web llega en minutos.
    return this.config(device);
  }

  /**
   * Guarda un lote. Cada medición se acepta (guardada o ya lo estaba) o se rechaza para
   * siempre; un fallo del servidor hace fallar la petición y la base lo reintenta todo.
   * Los avisos se deciden al final, una vez por lote y solo con lo que era nuevo.
   */
  async receive(device: Device, items: object[]): Promise<BatchResult> {
    const enabled = await this.settings.getMeasures(device.profileId);
    const result: BatchResult = { accepted: [], rejected: [] };
    const fresh: DeviceMetricDto[] = [];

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
        fresh.push(dto);
      }
      result.accepted.push(dto.clientId);
    }

    await this.devices.saveStatus(device.id, { lastSeenAt: new Date() });
    await this.alert(device, fresh);
    return result;
  }

  /**
   * Reglas de MEJORAS-11 (puntos 6 y 7): nada atrasado y, como mucho, lo más reciente.
   * La banda solo avisa con `alert`, con la pausa entre avisos y la puesta a mano; el resto
   * de aparatos, como una medición hecha a mano.
   */
  private async alert({ id, profileId }: Device, saved: DeviceMetricDto[]) {
    const recent = saved
      .filter((m) => Date.now() - Date.parse(m.createdAt) <= STALE_MS)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    await this.notifyFirst(
      profileId,
      recent.filter((m) => !m.continuous),
    );

    const band = recent.filter((m) => m.continuous && m.alert);
    if (band.length === 0) return;
    if ((await this.pausedDevices(profileId)).includes(id)) return;
    const [{ alertPauseMinutes }, { pulse }] = await Promise.all([
      this.getOptions(profileId),
      this.settings.getThresholds(profileId),
    ]);
    const last = (await this.values.getValue(profileId, LAST_ALERT_KEY)) as {
      at: string;
      danger: boolean;
    } | null;
    const paused =
      !!last && Date.now() - Date.parse(last.at) < alertPauseMinutes * 60_000;
    const isDanger = (m: DeviceMetricDto) =>
      rangeStatus(m.pulse, pulse) === 'danger';
    // La pausa no calla un empeoramiento: de aviso a alerta se avisa igualmente.
    const due = paused ? band.filter((m) => !last.danger && isDanger(m)) : band;
    const sent = await this.notifyFirst(profileId, due);
    if (sent) {
      await this.values.setValue(profileId, LAST_ALERT_KEY, {
        at: new Date().toISOString(),
        danger: isDanger(sent),
      });
    }
  }

  /** Avisa de la primera (la más reciente) que esté fuera de rango. */
  private async notifyFirst(profileId: string, metrics: DeviceMetricDto[]) {
    for (const m of metrics) {
      const sent = await this.notifications.notifyNewMetric(
        profileId,
        { ...m, id: m.clientId },
        () => this.metrics.findAllMetrics(profileId),
      );
      if (sent) return m;
    }
    return null;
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

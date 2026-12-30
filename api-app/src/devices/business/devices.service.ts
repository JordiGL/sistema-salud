import { createHash, randomInt, randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { HealthRepository } from '../../health/persistence/health.repository.js';
import { parseValues } from '../../settings/business/extra-values.js';
import { SettingsRepository } from '../../settings/persistence/settings.repository.js';
import { SettingsService } from '../../settings/business/settings.service.js';
import {
  disabledWithValue,
  type ProfileMeasure,
} from '../../settings/business/measures.js';
import {
  DeviceRepository,
  type Device,
  type Nearby,
  type Peripheral,
  type Seen,
} from '../persistence/device.repository.js';
import { isSame, MAX_PERIPHERALS, withTypes } from './peripherals.js';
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

/** Sin las letras que se confunden (i, l, o): se teclea en el móvil. */
const WIFI_LETTERS = 'abcdefghjkmnpqrstuvwxyz';
/**
 * Contraseña de la red «Vitalai base» en las bases que aún no dicen la suya (`networkPassword`): sale del
 * token, y la base la calcula igual (base-app, `wifi.py`).
 */
export const wifiPassword = (tokenHash: string) =>
  [
    ...createHash('sha256')
      .update('wifi:' + tokenHash)
      .digest(),
  ]
    .slice(0, 12)
    .map((byte) => WIFI_LETTERS[byte % WIFI_LETTERS.length])
    .join('');

/** Cambia cada vez que se enlaza: así sabe la web que ya se ha usado el código. No dice nada del token. */
const linkIdOf = (tokenHash: string) =>
  createHash('sha256')
    .update('link:' + tokenHash)
    .digest('hex')
    .slice(0, 12);

/** Las bases sin actualizar abren una red sin contraseña y su página pide este código. */
const oldWifiCode = (tokenHash: string) => tokenHash.slice(0, 6).toUpperCase();

/** Sin 0/O ni 1/I/L: el código se copia a mano si hace falta. */
const PAIRING_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const PAIRING_LENGTH = 8;
/** Lo que vale un código para dar de alta una base. */
const PAIRING_MS = 15 * 60_000;
/** Los códigos caducados se guardan un día más y se limpian al pedir otro. */
const PAIRING_KEEP_MS = 24 * 60 * 60_000;

const normalizeCode = (code: string) =>
  code.toUpperCase().replace(/[^A-Z0-9]/g, '');
const hashCode = (code: string) =>
  createHash('sha256').update(normalizeCode(code)).digest('hex');

const OPTIONS_KEY = 'device_options';
/** Bases a las que se ha pedido abrir su red para cambiar sus opciones: { [id]: { at } }. */
const WIFI_KEY = 'device_wifi_request';
/** Bases que se actualizan solas de madrugada: { [id]: true }. Apagado de entrada. */
const AUTO_UPDATE_KEY = 'device_auto_update';
/** La base mira cada 2 minutos como mucho: la petición vale un rato. */
const WIFI_REQUEST_MS = 30 * 60_000;
/** Órdenes pedidas desde la web a cada base: { [id]: { kind, at } }. */
const COMMAND_KEY = 'device_command';
/** Lo que cada base dice de su programa: { [id]: { version, available, last } }. */
const SOFTWARE_KEY = 'device_software';
/** La base mira cada 2 minutos como mucho (y en una actualización puede reiniciarse): la orden vale un rato. */
const COMMAND_MS = 30 * 60_000;
/** Cuándo se avisó por última vez del pulso de la banda. */
const LAST_ALERT_KEY = 'device_last_alert';
/** Más antiguas que esto (la base estuvo sin internet), ya no avisan. */
const STALE_MS = 2 * 60 * 60_000;
const LOW_BATTERY = 15;
/** Lo que admite el nombre de una base (device.dto.ts). */
const MAX_NAME = 60;
/** Margen para el reloj de la base. */
const CLOCK_MARGIN_MS = 5 * 60_000;

export interface BatchResult {
  accepted: string[];
  rejected: { clientId: string | null; reason: string }[];
}

export interface WifiRequest {
  at: string;
}

export type CommandKind = 'update' | 'restart';
export interface Command {
  kind: CommandKind;
  at: string;
}
/** El resultado de la última orden que atendió la base. */
export interface LastOrder {
  kind: CommandKind;
  at: string;
  ok: boolean;
  version?: string;
  message?: string;
}
/** Lo que dice ser la base; si no dice nada, es una Raspberry. */
export type Platform = 'android' | 'esp32';
export interface Software {
  platform?: Platform;
  version: string | null;
  available: string | null;
  last: LastOrder | null;
  /** Su red «Vitalai base» lleva contraseña. */
  wifiPassword?: true;
  /** La contraseña de su red: siempre la misma. Quien la dice también sabe enlazarse desde un móvil. */
  networkPassword?: string;
}
/** Lo que se ve y lo que se pide desde la web de una base: solo para quien puede editarla. */
export interface Maintenance {
  software: Software | null;
  command: Command | null;
  autoUpdate: boolean;
}

/** Lo que ve la web de una base (nunca el hash del token). */
const publicDevice = (
  d: Device,
  withWifiCode = false,
  request: WifiRequest | null = null,
  maintenance: Maintenance | null = null,
) => ({
  id: d.id,
  name: d.name,
  createdAt: d.createdAt,
  lastSeenAt: d.lastSeenAt,
  lastReadingAt: d.lastReadingAt,
  battery: d.battery,
  nearby: d.nearby as Nearby | null,
  peripherals: peripheralsOf(d),
  // Con él se entra en las opciones de la base: solo para quien puede editarla.
  ...(withWifiCode
    ? {
        wifiCode:
          maintenance?.software?.networkPassword ??
          (maintenance?.software?.wifiPassword
            ? wifiPassword(d.tokenHash)
            : oldWifiCode(d.tokenHash)),
        linkId: linkIdOf(d.tokenHash),
        // El de la petición en curso, si hay.
        wifiRequest: request && { at: request.at },
        software: maintenance?.software ?? null,
        autoUpdate: maintenance?.autoUpdate ?? false,
        // La orden pedida que la base aún no ha atendido.
        command: maintenance?.command
          ? {
              ...maintenance.command,
              expiresAt: new Date(
                Date.parse(maintenance.command.at) + COMMAND_MS,
              ).toISOString(),
            }
          : null,
      }
    : {}),
});

const peripheralsOf = (d: Device) =>
  (d.peripherals as unknown as Peripheral[] | null) ?? [];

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

  async list(profileId: string, canEdit: boolean) {
    const requests = canEdit ? await this.wifiRequests(profileId) : {};
    const commands = canEdit ? await this.commands(profileId) : {};
    const software = canEdit ? await this.softwares(profileId) : {};
    const auto = canEdit ? await this.autoUpdates(profileId) : {};
    return (await this.devices.findByProfile(profileId)).map((d) =>
      publicDevice(d, canEdit, this.currentRequest(requests[d.id]), {
        autoUpdate: auto[d.id] === true,
        software: software[d.id] ?? null,
        command: this.pendingCommand(commands[d.id], software[d.id]),
      }),
    );
  }

  /** El token solo se devuelve aquí: después ya no se puede recuperar. */
  async create(profileId: string, name: string, userId: string) {
    await this.checkName(profileId, name);
    const token = newDeviceToken();
    const device = await this.devices.create({
      profileId,
      name: name.trim(),
      tokenHash: hashDeviceToken(token),
      createdById: userId,
    });
    return { device: publicDevice(device, true), token };
  }

  /**
   * Un código de un solo uso para dar de alta una base nueva sin copiar su token: se escribe en la
   * orden de instalación y la base lo canjea por el token (`pair`). Solo se ve ahora.
   */
  async createPairing(profileId: string, name: string, userId: string) {
    await this.checkName(profileId, name);
    return this.newCode(profileId, name.trim(), userId, null);
  }

  /**
   * Un código para una base que ya existe (app reinstalada, otro móvil, otra tarjeta SD): quien lo canjee
   * pasa a ser esa base, con su nombre, sus dispositivos y su historial. La anterior sigue hasta entonces.
   */
  async relink(profileId: string, id: string, userId: string) {
    const device = await this.find(profileId, id);
    return this.newCode(profileId, device.name, userId, device.id);
  }

  private async newCode(
    profileId: string,
    name: string,
    userId: string,
    deviceId: string | null,
  ) {
    const raw = Array.from({ length: PAIRING_LENGTH }, () =>
      PAIRING_ALPHABET.charAt(randomInt(PAIRING_ALPHABET.length)),
    ).join('');
    const now = Date.now();
    const expiresAt = new Date(now + PAIRING_MS);
    await this.devices.createPairing(
      {
        profileId,
        name,
        deviceId,
        codeHash: hashCode(raw),
        createdById: userId,
        expiresAt,
      },
      new Date(now - PAIRING_KEEP_MS),
    );
    return {
      code: `${raw.slice(0, 4)}-${raw.slice(4)}`,
      expiresAt: expiresAt.toISOString(),
    };
  }

  /** Pide a la base que abra su red «Vitalai base» para cambiar sus opciones. */
  async requestWifi(profileId: string, id: string) {
    await this.find(profileId, id);
    const request: WifiRequest = { at: new Date().toISOString() };
    await this.values.mergeValue(profileId, WIFI_KEY, { [id]: request });
    return request;
  }

  /** Pide a la base que se actualice o se reinicie: lo hará en su próximo aviso. */
  async requestCommand(profileId: string, id: string, kind: CommandKind) {
    await this.find(profileId, id);
    const command: Command = { kind, at: new Date().toISOString() };
    await this.values.mergeValue(profileId, COMMAND_KEY, { [id]: command });
    return {
      ...command,
      expiresAt: new Date(Date.parse(command.at) + COMMAND_MS).toISOString(),
    };
  }

  /** Que la base se actualice sola de madrugada, cuando haya una versión nueva. */
  async setAutoUpdate(profileId: string, id: string, enabled: boolean) {
    await this.find(profileId, id);
    await this.values.mergeValue(profileId, AUTO_UPDATE_KEY, { [id]: enabled });
  }

  private async autoUpdates(profileId: string) {
    return ((await this.values.getValue(profileId, AUTO_UPDATE_KEY)) ??
      {}) as Record<string, boolean>;
  }

  private async commands(profileId: string) {
    return ((await this.values.getValue(profileId, COMMAND_KEY)) ??
      {}) as Record<string, Command>;
  }

  private async softwares(profileId: string) {
    return ((await this.values.getValue(profileId, SOFTWARE_KEY)) ??
      {}) as Record<string, Software>;
  }

  /** La orden vigente que la base aún no ha atendido (si ya informó de ella, ya no cuenta). */
  private pendingCommand(
    command: Command | undefined,
    software: Software | undefined,
  ) {
    if (!command || Date.now() - Date.parse(command.at) >= COMMAND_MS) {
      return null;
    }
    return software?.last?.at === command.at ? null : command;
  }

  private async wifiRequests(profileId: string) {
    return ((await this.values.getValue(profileId, WIFI_KEY)) ?? {}) as Record<
      string,
      WifiRequest
    >;
  }

  /** La petición, si aún vale. */
  private currentRequest(request: WifiRequest | undefined) {
    return request && Date.now() - Date.parse(request.at) < WIFI_REQUEST_MS
      ? request
      : null;
  }

  /** El nombre o, si mientras tanto otra base se ha quedado con él, «Casa 2», «Casa 3»… */
  private async freeName(profileId: string, name: string) {
    const taken = (await this.devices.findByProfile(profileId)).map((d) =>
      d.name.toLowerCase(),
    );
    let free = name;
    for (let n = 2; taken.includes(free.toLowerCase()); n++) {
      free = `${name.slice(0, MAX_NAME - 4)} ${n}`;
    }
    return free;
  }

  async rename(profileId: string, id: string, name: string) {
    await this.checkName(profileId, name, id);
    await this.change(profileId, id, { name: name.trim() });
  }

  /** Dos bases activas del perfil no pueden llamarse igual (sin mirar mayúsculas): no se distinguirían. */
  private async checkName(profileId: string, name: string, ownId?: string) {
    const wanted = name.trim().toLowerCase();
    const devices = await this.devices.findByProfile(profileId);
    if (
      devices.some((d) => d.id !== ownId && d.name.toLowerCase() === wanted)
    ) {
      throw new ConflictException('NAME_IN_USE');
    }
  }

  async revoke(profileId: string, id: string) {
    await this.change(profileId, id, { revokedAt: new Date() });
  }

  /**
   * Añade un aparato a una base: uno de los que ve (`address`) o uno escrito a mano o buscado
   * desde el navegador (`name`: parte de su nombre o su código).
   */
  async addPeripheral(
    profileId: string,
    id: string,
    { address, name }: { address?: string; name?: string },
  ) {
    const device = await this.find(profileId, id);
    const seen = (device.nearby as Nearby | null)?.devices ?? [];
    const text = name?.trim();
    let found: Pick<Peripheral, 'type' | 'address' | 'name'>;
    if (text) {
      const match = seen.find((s) => isSame({ address: '', name: text }, s));
      found = { type: match?.type ?? null, address: '', name: text };
    } else {
      // El nombre y el tipo son los que ha enviado la base, no lo que diga la petición.
      const match = seen.find((s) => s.address === address);
      if (!match) throw new BadRequestException('UNKNOWN_PERIPHERAL');
      found = match;
    }

    const list = peripheralsOf(device);
    const already = list.some((p) =>
      found.address
        ? isSame(p, found)
        : p.name.toLowerCase() === found.name.toLowerCase(),
    );
    if (already) return;
    if (list.length >= MAX_PERIPHERALS) {
      throw new BadRequestException('TOO_MANY_PERIPHERALS');
    }
    await this.devices.setPeripherals(id, [
      ...list,
      { ...found, id: randomUUID(), paused: false },
    ]);
  }

  async removePeripheral(profileId: string, id: string, peripheralId: string) {
    await this.changePeripheral(profileId, id, peripheralId, () => null);
  }

  async pausePeripheral(
    profileId: string,
    id: string,
    peripheralId: string,
    paused: boolean,
  ) {
    await this.changePeripheral(profileId, id, peripheralId, (p) => ({
      ...p,
      paused,
    }));
  }

  private async changePeripheral(
    profileId: string,
    id: string,
    peripheralId: string,
    change: (p: Peripheral) => Peripheral | null,
  ) {
    const list = peripheralsOf(await this.find(profileId, id));
    if (!list.some((p) => p.id === peripheralId)) {
      throw new NotFoundException('Aparato no encontrado');
    }
    await this.devices.setPeripherals(
      id,
      list.flatMap((p) => (p.id === peripheralId ? (change(p) ?? []) : p)),
    );
  }

  private async find(profileId: string, id: string) {
    const device = (await this.devices.findByProfile(profileId)).find(
      (d) => d.id === id,
    );
    if (!device) throw new NotFoundException('Base no encontrada');
    return device;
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

  // --- DESDE LA BASE ---

  /** Canjea el código por el token de la base, nueva o ya existente. Solo se devuelve aquí. */
  async pair(code: string) {
    const pairing =
      normalizeCode(code).length === PAIRING_LENGTH
        ? await this.devices.consumePairing(hashCode(code), new Date())
        : null;
    // Caducado, usado o inventado: la misma respuesta.
    if (!pairing) throw new BadRequestException('INVALID_PAIRING');
    const token = newDeviceToken();
    if (pairing.deviceId) {
      const replaced = await this.devices.replaceToken(
        pairing.deviceId,
        hashDeviceToken(token),
      );
      // La han quitado mientras tanto.
      if (!replaced) throw new BadRequestException('INVALID_PAIRING');
      return { token };
    }
    await this.devices.create({
      profileId: pairing.profileId,
      name: await this.freeName(pairing.profileId, pairing.name),
      tokenHash: hashDeviceToken(token),
      createdById: pairing.createdById as string,
    });
    return { token };
  }

  /** La base activa de ese token, o null. */
  authenticate(token: string): Promise<Device | null> {
    return this.devices.findActiveByTokenHash(hashDeviceToken(token));
  }

  /** Lo que la base necesita para vigilar: nada del historial. */
  async config(device: Device) {
    const { profileId } = device;
    const [thresholds, measures, options] = await Promise.all([
      this.settings.getThresholds(profileId),
      this.settings.getMeasures(profileId),
      this.getOptions(profileId),
    ]);
    const request = this.currentRequest(
      (await this.wifiRequests(profileId))[device.id],
    );
    const command = this.pendingCommand(
      (await this.commands(profileId))[device.id],
      (await this.softwares(profileId))[device.id],
    );
    const autoUpdate = (await this.autoUpdates(profileId))[device.id] === true;
    return {
      // Actualizar o reiniciar: una sola vez por cada orden (lleva su fecha).
      command,
      // Si debe actualizarse sola cuando haya una versión nueva (de madrugada).
      autoUpdate,
      thresholds,
      measures,
      options,
      // Cada petición lleva su fecha: la base solo abre la red una vez por cada una.
      wifiRequest: request?.at ?? null,
      // Solo lo usan las bases sin actualizar; las demás calculan su contraseña.
      wifiCode: request ? oldWifiCode(device.tokenHash) : null,
      peripherals: peripheralsOf(device).map(({ type, address, name }) => ({
        type,
        address,
        name,
      })),
    };
  }

  async heartbeat(
    device: Device,
    status: {
      lastReadingAt?: string;
      battery?: number;
      batteries?: { address: string; name: string; level: number }[];
      nearby?: (Omit<Seen, 'type'> & Partial<Pick<Seen, 'type'>>)[];
      software?: {
        platform?: Platform;
        version?: string;
        available?: string;
        last?: LastOrder;
        wifiPassword?: boolean;
        networkPassword?: string;
      };
    },
  ) {
    if (status.software) await this.saveSoftware(device, status.software);
    const nearby = status.nearby?.map(({ type = 'heart', address, name }) => ({
      type,
      address,
      name,
    }));
    // Antes de guardar: hace falta la batería anterior.
    const wasFine = device.battery === null || device.battery > LOW_BATTERY;
    await this.devices.saveStatus(device.id, {
      lastSeenAt: new Date(),
      ...(status.lastReadingAt
        ? { lastReadingAt: new Date(status.lastReadingAt) }
        : {}),
      ...(status.battery !== undefined ? { battery: status.battery } : {}),
      ...(nearby
        ? { nearby: { at: new Date().toISOString(), devices: nearby } }
        : {}),
    });
    let list = peripheralsOf(device);
    let changed = false;
    const typed = nearby && withTypes(list, nearby);
    if (typed) {
      list = typed;
      changed = true;
    }
    const low: { name: string; level: number }[] = [];
    if (status.batteries) {
      list = list.map((p) => {
        const reported = status.batteries!.find((b) => isSame(p, b));
        if (!reported || reported.level === p.battery) return p;
        changed = true;
        // Una sola vez, al bajar del límite.
        const wasFine = p.battery == null || p.battery > LOW_BATTERY;
        if (reported.level <= LOW_BATTERY && wasFine) {
          low.push({ name: p.name, level: reported.level });
        }
        return { ...p, battery: reported.level };
      });
    }
    if (changed) {
      await this.devices.setPeripherals(device.id, list);
      device.peripherals = list as unknown as Device['peripherals'];
    }
    for (const { name, level } of low) {
      await this.notifications.sendToProfile(
        device.profileId,
        'alerts',
        (locale, profile) => buildBatteryMessage(level, locale, profile, name),
      );
    }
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

  /** Solo se escribe si ha cambiado: llega en cada aviso. */
  private async saveSoftware(
    device: Device,
    reported: {
      platform?: Platform;
      version?: string;
      available?: string;
      last?: LastOrder;
      wifiPassword?: boolean;
      networkPassword?: string;
    },
  ) {
    const all = await this.softwares(device.profileId);
    const next: Software = {
      ...(reported.platform ? { platform: reported.platform } : {}),
      version: reported.version ?? null,
      available: reported.available ?? null,
      last: reported.last ?? null,
      ...(reported.wifiPassword ? { wifiPassword: true as const } : {}),
      ...(reported.networkPassword
        ? { networkPassword: reported.networkPassword }
        : {}),
    };
    if (JSON.stringify(all[device.id]) === JSON.stringify(next)) return;
    await this.values.mergeValue(device.profileId, SOFTWARE_KEY, {
      [device.id]: next,
    });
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
    const { historyMinutes } = await this.getOptions(device.profileId);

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
      if (
        !(await this.metrics.findMetric(device.profileId, dto.clientId)) &&
        !(await this.isRepeatedHistory(device, dto, historyMinutes))
      ) {
        await this.metrics.createMetric(device.profileId, {
          id: dto.clientId,
          createdAt: new Date(dto.createdAt),
          bloodPressure: dto.bloodPressure,
          pulse: dto.pulse,
          spo2: dto.spo2,
          weight: dto.weight,
          ...(dto.values ? { values: dto.values } : {}),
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
   * Móvil y Raspberry leyendo la misma banda: las del historial saldrían dobles. Se dan por
   * recibidas sin guardarlas. Las que avisan se guardan siempre.
   */
  private isRepeatedHistory(
    device: Device,
    dto: DeviceMetricDto,
    historyMinutes: number,
  ): Promise<boolean> {
    const { sourceName } = dto;
    if (!dto.continuous || dto.alert || !sourceName)
      return Promise.resolve(false);
    const at = Date.parse(dto.createdAt);
    const span = historyMinutes * 60_000;
    return this.metrics.hasDeviceMetric(
      device.profileId,
      device.id,
      sourceName,
      new Date(at - span),
      new Date(at + span),
    );
  }

  /**
   * Reglas de MEJORAS-11 (puntos 6 y 7): nada atrasado y, como mucho, lo más reciente.
   * La banda solo avisa con `alert`, con la pausa entre avisos; el resto de aparatos, como
   * una medición hecha a mano. Un aparato en pausa no avisa.
   */
  private async alert(device: Device, saved: DeviceMetricDto[]) {
    const { profileId } = device;
    const list = peripheralsOf(device);
    const isPaused = (m: DeviceMetricDto) => {
      const source = { address: m.address, name: m.sourceName };
      return !!list.find((p) => isSame(p, source))?.paused;
    };
    const recent = saved
      .filter((m) => Date.now() - Date.parse(m.createdAt) <= STALE_MS)
      .filter((m) => !isPaused(m))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    await this.notifyFirst(
      profileId,
      recent.filter((m) => !m.continuous),
    );

    const band = recent.filter((m) => m.continuous && m.alert);
    if (band.length === 0) return;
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
    enabled: readonly ProfileMeasure[],
  ): Promise<string | null> {
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    if (errors.length) return `INVALID: ${errors[0].property}`;

    const at = Date.parse(dto.createdAt);
    if (at > Date.now() + CLOCK_MARGIN_MS) return 'FUTURE_DATE';
    if (at < device.createdAt.getTime() - CLOCK_MARGIN_MS) return 'TOO_OLD';

    if (dto.values !== undefined) {
      try {
        dto.values = parseValues(dto.values, false) as Record<string, number>;
      } catch {
        return 'INVALID: values';
      }
    }
    const values = [dto.bloodPressure, dto.pulse, dto.spo2, dto.weight];
    const extra = Object.keys(dto.values ?? {});
    if (values.every((v) => v === undefined || v === null) && !extra.length) {
      return 'NO_VALUES';
    }
    const [sys, dia] = (dto.bloodPressure ?? '').split('/').map(Number);
    if (dto.bloodPressure && sys < dia) return 'INVALID: bloodPressure';

    const disabled: string[] = disabledWithValue(dto, enabled);
    for (const key of extra) {
      if (!(enabled as string[]).includes(key)) disabled.push(key);
    }
    return disabled.length ? `MEASURE_DISABLED: ${disabled.join(', ')}` : null;
  }
}

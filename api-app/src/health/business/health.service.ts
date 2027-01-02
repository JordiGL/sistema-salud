import { Injectable, BadRequestException } from '@nestjs/common';
import { HealthRepository } from '../persistence/health.repository.js';
import { NotificationsService } from '../../notifications/business/notifications.service.js';
import { SettingsService } from '../../settings/business/settings.service.js';
import { disabledWithValue } from '../../settings/business/measures.js';
import {
  parseValues,
  storedValues,
} from '../../settings/business/extra-values.js';
import { isKnownOption } from '../../settings/business/custom-options.js';
import {
  areValidSources,
  namesOf,
  sourcesOf,
  type Sources,
} from './metric-sources.js';

export interface CreateHealthData {
  bloodPressure?: string;
  pulse?: number;
  spo2?: number;
  weight?: number;
  ca125?: number;
  /** Medidas nuevas (glucosa, temperatura…); al editar, null borra una. */
  values?: Record<string, number | null>;
  measurementContext?: string;
  weightLocation?: string;
  notes?: string;
  createdAt?: string;
  clientId?: string;
  source?: string;
  sourceName?: string;
  /** Qué aparato midió cada valor; lo que no está se escribió a mano. */
  sources?: Sources;
}

export interface CreateEventData {
  type: string;
  notes?: string;
  date?: Date | string;
  clientId?: string;
}

export interface HistoryFilters {
  range?: '7d' | '15d' | '30d' | 'all';
  context?: string;
  location?: string;
  /** Días de mediciones de una base que se quieren; sin indicar, todas. */
  deviceDays?: number;
}

const RANGE_DAYS = { '7d': 7, '15d': 15, '30d': 30 } as const;

/** Desde cuándo pide el rango; sin fecha para 'all' o sin rango (todo). */
function rangeStart(range: HistoryFilters['range']): Date | undefined {
  if (!range || range === 'all') return undefined;
  const date = new Date();
  date.setDate(date.getDate() - RANGE_DAYS[range]);
  return date;
}

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);

/** La sistólica (primera cifra) no puede ser menor que la diastólica. */
function assertBloodPressureOrder(bloodPressure?: string | null) {
  if (!bloodPressure) return;
  const parts = bloodPressure.split('/');
  if (parts.length !== 2) return;
  const sys = Number(parts[0]);
  const dia = Number(parts[1]);
  if (!isNaN(sys) && !isNaN(dia) && sys < dia) {
    throw new BadRequestException(
      'Systolic blood pressure must be greater than diastolic.',
    );
  }
}

const VALUE_FIELDS = [
  'bloodPressure',
  'pulse',
  'spo2',
  'weight',
  'ca125',
] as const;

/** true si el registro tiene al menos una medición. */
function hasAnyValue(
  data: Partial<Record<(typeof VALUE_FIELDS)[number], unknown>> & {
    values?: unknown;
  },
) {
  return (
    VALUE_FIELDS.some((field) => (data[field] ?? '') !== '') ||
    Object.keys(storedValues(data.values)).length > 0
  );
}

const NO_VALUES = 'Indica al menos una medición.';

@Injectable()
export class HealthService {
  constructor(
    private readonly repository: HealthRepository,
    private readonly notifications: NotificationsService,
    private readonly settings: SettingsService,
  ) {}

  /** Las medidas que el perfil no lleva no se guardan (nadie las vería): 400. */
  private async assertMeasuresEnabled(
    profileId: string,
    data: Partial<CreateHealthData>,
  ) {
    const enabled = await this.settings.getMeasures(profileId);
    const disabled: string[] = disabledWithValue(data, enabled);
    for (const [key, value] of Object.entries(data.values ?? {})) {
      if (value !== null && !(enabled as string[]).includes(key)) {
        disabled.push(key);
      }
    }
    if (disabled.length) {
      throw new BadRequestException(`MEASURE_DISABLED: ${disabled.join(', ')}`);
    }
  }

  /** El contexto, el lugar y el tipo de evento: de serie o propios del perfil. */
  private async assertOptions(
    profileId: string,
    data: {
      measurementContext?: string | null;
      weightLocation?: string | null;
      type?: string;
    },
  ) {
    const checks = [
      ['context', data.measurementContext, 'INVALID_CONTEXT'],
      ['location', data.weightLocation, 'INVALID_LOCATION'],
      ['event', data.type, 'INVALID_EVENT_TYPE'],
    ] as const;
    const used = checks.filter(
      ([, value]) => typeof value === 'string' && value,
    );
    if (!used.length) return;
    const custom = await this.settings.getCustomOptions(profileId);
    for (const [kind, value, error] of used) {
      if (!isKnownOption(kind, value as string, custom)) {
        throw new BadRequestException(error);
      }
    }
  }

  // Todas las operaciones son sobre un perfil (ProfileAccessGuard ya ha comprobado el acceso).

  async recordHealthData(
    profileId: string,
    data: CreateHealthData,
    authorId?: string,
  ) {
    if (data.values !== undefined) {
      data.values = parseValues(
        data.values,
        false,
        await this.settings.getCustomMeasures(profileId),
      );
    }
    if (!hasAnyValue(data)) {
      throw new BadRequestException(NO_VALUES);
    }
    assertBloodPressureOrder(data.bloodPressure);
    await this.assertMeasuresEnabled(profileId, data);
    await this.assertOptions(profileId, data);

    // Reenvío de un registro que ya se guardó: se devuelve, sin duplicar ni volver a avisar.
    // Si el id ya existe en otro perfil, la base de datos lo rechaza (409).
    const { clientId, source, sourceName, sources, ...fields } = data;
    if (sources && !areValidSources(sources, fields)) {
      throw new BadRequestException('INVALID_SOURCES');
    }
    const existing =
      clientId && (await this.repository.findMetric(profileId, clientId));
    if (existing) return existing;

    const created = await this.repository.createMetric(profileId, {
      ...fields,
      ...(clientId ? { id: clientId } : {}),
      ...(source === 'bluetooth'
        ? { source, sourceName, ...(sources ? { sources } : {}) }
        : {}),
      // Siempre la cuenta de la sesión, nunca lo que diga la petición.
      createdById: authorId ?? null,
    });
    // Aviso a los dispositivos suscritos si el registro está fuera de rango.
    // Se espera antes de responder: en Vercel la función se detiene al responder.
    await this.notifications.notifyNewMetric(profileId, created, () =>
      this.repository.findAllMetrics(profileId),
    );
    return created;
  }

  async getHistory(
    profileId: string,
    { range, context, location, deviceDays }: HistoryFilters,
  ) {
    return this.repository.findAllMetrics(profileId, {
      startDate: rangeStart(range),
      context,
      location,
      ...(deviceDays ? { deviceSince: daysAgo(deviceDays) } : {}),
    });
  }

  /** Mediciones de una base que no entran al pedir solo los últimos `days` días. */
  async countOlderDeviceMetrics(profileId: string, days: number) {
    const count = await this.repository.countDeviceMetricsBefore(
      profileId,
      daysAgo(days),
    );
    return { count };
  }

  async removeHealthData(profileId: string, id: string) {
    return this.repository.deleteMetric(profileId, id);
  }

  async updateHealthData(
    profileId: string,
    id: string,
    data: Partial<CreateHealthData>,
  ) {
    // El origen no se cambia desde fuera: lo decide lo que se edite.
    const { createdAt, ...rest } = data;
    delete rest.source;
    delete rest.sourceName;
    delete rest.sources;
    assertBloodPressureOrder(rest.bloodPressure);
    if (rest.values !== undefined) {
      rest.values = parseValues(
        rest.values,
        true,
        await this.settings.getCustomMeasures(profileId),
      );
    }
    await this.assertMeasuresEnabled(profileId, rest);
    await this.assertOptions(profileId, rest);
    await this.assertKeepsAValue(profileId, id, rest);
    const { values, ...columns } = rest;
    return this.repository.updateMetric(profileId, id, {
      ...columns,
      ...(values === undefined
        ? {}
        : { values: await this.mergedValues(profileId, id, values) }),
      ...(await this.originAfter(profileId, id, rest)),
      ...(createdAt ? { createdAt: new Date(createdAt) } : {}),
    });
  }

  /** Las medidas nuevas del registro con los cambios (null borra); sin ninguna, null. */
  private async mergedValues(
    profileId: string,
    id: string,
    changes: Record<string, number | null>,
  ) {
    const current = await this.repository.findMetric(profileId, id);
    const merged: Record<string, number | null> = {
      ...storedValues(current?.values),
      ...changes,
    };
    for (const key of Object.keys(merged)) {
      if (merged[key] === null) delete merged[key];
    }
    return Object.keys(merged).length
      ? (merged as Record<string, number>)
      : null;
  }

  /**
   * El origen al corregir valores: los que cambian pasan a estar escritos a mano y los demás
   * conservan su aparato. Sin ninguno medido, la medición pasa a ser manual.
   */
  private async originAfter(
    profileId: string,
    id: string,
    changes: Partial<CreateHealthData>,
  ) {
    if (
      VALUE_FIELDS.every((field) => changes[field] === undefined) &&
      changes.values === undefined
    ) {
      return {};
    }
    const current = await this.repository.findMetric(profileId, id);
    if (!current || (current.source ?? 'manual') === 'manual') return {};
    const before = storedValues(current.values) as Record<string, number>;
    const changed: string[] = [
      ...VALUE_FIELDS.filter(
        (field) =>
          changes[field] !== undefined && changes[field] !== current[field],
      ),
      ...Object.entries(changes.values ?? {})
        .filter(([key, value]) => (value ?? undefined) !== before[key])
        .map(([key]) => key),
    ];
    if (!changed.length) return {};
    const left = Object.fromEntries(
      Object.entries(sourcesOf(current)).filter(
        ([key]) => !changed.includes(key),
      ),
    );
    return Object.keys(left).length
      ? { sourceName: namesOf(left), sources: left }
      : { source: 'manual', sourceName: null, sources: null };
  }

  /** Al editar no se puede dejar el registro sin ninguna medición. */
  private async assertKeepsAValue(
    profileId: string,
    id: string,
    changes: Partial<CreateHealthData>,
  ) {
    // Solo puede quedarse vacío si se está borrando algún valor (null).
    const clearsExtra = Object.values(changes.values ?? {}).includes(null);
    if (!clearsExtra && !VALUE_FIELDS.some((field) => changes[field] === null))
      return;
    const current = await this.repository.findMetric(profileId, id);
    // Si no existe, la actualización responderá 404.
    if (!current) return;
    // Un campo que no llega (undefined) conserva el valor guardado.
    const result = Object.fromEntries(
      VALUE_FIELDS.map((field) => [
        field,
        changes[field] === undefined ? current[field] : changes[field],
      ]),
    );
    const values = {
      ...storedValues(current.values),
      ...(changes.values ?? {}),
    };
    if (!hasAnyValue({ ...result, values })) {
      throw new BadRequestException(NO_VALUES);
    }
  }

  // --- HEALTH EVENTS ---

  async recordEvent(
    profileId: string,
    data: CreateEventData,
    authorId?: string,
  ) {
    const { clientId } = data;
    const existing =
      clientId && (await this.repository.findEvent(profileId, clientId));
    if (existing) return existing;
    await this.assertOptions(profileId, { type: data.type });

    const eventDate = data.date ? new Date(data.date) : new Date();
    return this.repository.createEvent(profileId, {
      ...(clientId ? { id: clientId } : {}),
      createdById: authorId ?? null,
      type: data.type,
      notes: data.notes,
      date: eventDate,
    });
  }

  async getEvents(profileId: string, { range }: HistoryFilters) {
    return this.repository.findAllEvents(profileId, {
      startDate: rangeStart(range),
    });
  }

  async removeEvent(profileId: string, id: string) {
    return this.repository.deleteEvent(profileId, id);
  }

  async updateEvent(
    profileId: string,
    id: string,
    data: Partial<CreateEventData>,
  ) {
    const { date, ...rest } = data;
    await this.assertOptions(profileId, { type: rest.type });
    return this.repository.updateEvent(profileId, id, {
      ...rest,
      ...(date ? { date: new Date(date) } : {}),
    });
  }
}

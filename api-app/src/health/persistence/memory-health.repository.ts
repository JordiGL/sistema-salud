import { Prisma } from '../../generated/prisma/client.js';

type Row = {
  id: string;
  profileId: string;
  createdAt: Date;
  [key: string]: unknown;
};

/**
 * Solo para tests: repositorio en memoria con el mismo comportamiento que HealthRepository
 * (filtra por perfil; error P2025 de Prisma si el registro no existe en el perfil y
 * P2002 si se crea con un id que ya existe).
 */
export function memoryHealthRepository() {
  const metrics: Row[] = [];
  const events: Row[] = [];
  let nextId = 1;
  const prismaError = (code: string) =>
    new Prisma.PrismaClientKnownRequestError(code, {
      code,
      clientVersion: 'test',
    });
  const inProfile = (rows: Row[], profileId: string) =>
    rows.filter((r) => r.profileId === profileId);
  const findIn = (rows: Row[], profileId: string, id: string) =>
    rows.find((r) => r.id === id && r.profileId === profileId) ?? null;
  const find = (rows: Row[], profileId: string, id: string) => {
    const row = findIn(rows, profileId, id);
    if (!row) throw prismaError('P2025');
    return row;
  };
  const remove = (rows: Row[], profileId: string, id: string) => {
    const row = find(rows, profileId, id);
    rows.splice(rows.indexOf(row), 1);
    return row;
  };
  const insert = (rows: Row[], row: Row) => {
    if (rows.some((r) => r.id === row.id)) throw prismaError('P2002');
    rows.push(row);
    return row;
  };

  return {
    createMetric: (profileId: string, data: Record<string, unknown>) =>
      Promise.resolve().then(() =>
        insert(metrics, {
          ...data,
          profileId,
          id: (data.id as string | undefined) ?? `m${nextId++}`,
          createdAt: data.createdAt
            ? new Date(data.createdAt as string)
            : new Date(),
        }),
      ),
    findAllMetrics: (profileId: string) =>
      Promise.resolve(
        inProfile(metrics, profileId).sort(
          (a, b) => +b.createdAt - +a.createdAt,
        ),
      ),
    findLastMetricDate: (profileId: string) => {
      const rows = inProfile(metrics, profileId);
      return Promise.resolve(
        rows.length
          ? new Date(Math.max(...rows.map((m) => +m.createdAt)))
          : null,
      );
    },
    hasDeviceMetric: (
      profileId: string,
      exceptDeviceId: string,
      sourceName: string,
      from: Date,
      to: Date,
    ) =>
      Promise.resolve(
        inProfile(metrics, profileId).some((m) => {
          const row = m as unknown as {
            deviceId?: string | null;
            sourceName?: string | null;
            pulse?: number | null;
            createdAt: Date;
          };
          return (
            !!row.deviceId &&
            row.deviceId !== exceptDeviceId &&
            row.sourceName === sourceName &&
            row.pulse != null &&
            row.createdAt > from &&
            row.createdAt < to
          );
        }),
      ),
    findMetric: (profileId: string, id: string) =>
      Promise.resolve(findIn(metrics, profileId, id)),
    updateMetric: (
      profileId: string,
      id: string,
      data: Record<string, unknown>,
    ) =>
      Promise.resolve().then(() =>
        Object.assign(find(metrics, profileId, id), data),
      ),
    deleteMetric: (profileId: string, id: string) =>
      Promise.resolve().then(() => remove(metrics, profileId, id)),
    createEvent: (profileId: string, data: Record<string, unknown>) =>
      Promise.resolve().then(() =>
        insert(events, {
          createdAt: new Date(),
          ...data,
          profileId,
          id: (data.id as string | undefined) ?? `e${nextId++}`,
        }),
      ),
    findAllEvents: (profileId: string) =>
      Promise.resolve(inProfile(events, profileId)),
    findEvent: (profileId: string, id: string) =>
      Promise.resolve(findIn(events, profileId, id)),
    updateEvent: (
      profileId: string,
      id: string,
      data: Record<string, unknown>,
    ) =>
      Promise.resolve().then(() =>
        Object.assign(find(events, profileId, id), data),
      ),
    deleteEvent: (profileId: string, id: string) =>
      Promise.resolve().then(() => remove(events, profileId, id)),
  };
}

import { Prisma } from '../../generated/prisma/client.js';

type Row = { id: string; createdAt: Date; [key: string]: unknown };

/**
 * Solo para tests: repositorio en memoria con el mismo comportamiento que HealthRepository
 * (incluido el error P2025 de Prisma cuando un registro no existe).
 */
export function memoryHealthRepository() {
  const metrics: Row[] = [];
  const events: Row[] = [];
  let nextId = 1;
  const notFound = () =>
    new Prisma.PrismaClientKnownRequestError('No existe', {
      code: 'P2025',
      clientVersion: 'test',
    });
  const find = (rows: Row[], id: string) => {
    const row = rows.find((r) => r.id === id);
    if (!row) throw notFound();
    return row;
  };
  const remove = (rows: Row[], id: string) => {
    const row = find(rows, id);
    rows.splice(rows.indexOf(row), 1);
    return row;
  };

  return {
    createMetric: (data: Record<string, unknown>) => {
      const row: Row = {
        ...data,
        id: (data.id as string | undefined) ?? `m${nextId++}`,
        createdAt: data.createdAt
          ? new Date(data.createdAt as string)
          : new Date(),
      };
      metrics.push(row);
      return Promise.resolve(row);
    },
    findAllMetrics: () =>
      Promise.resolve([...metrics].sort((a, b) => +b.createdAt - +a.createdAt)),
    findLastMetricDate: () =>
      Promise.resolve(
        metrics.length
          ? new Date(Math.max(...metrics.map((m) => +m.createdAt)))
          : null,
      ),
    findMetric: (id: string) =>
      Promise.resolve(metrics.find((m) => m.id === id) ?? null),
    updateMetric: (id: string, data: Record<string, unknown>) =>
      Promise.resolve(Object.assign(find(metrics, id), data)),
    deleteMetric: (id: string) => Promise.resolve(remove(metrics, id)),
    createEvent: (data: Record<string, unknown>) => {
      const row: Row = {
        createdAt: new Date(),
        ...data,
        id: (data.id as string | undefined) ?? `e${nextId++}`,
      };
      events.push(row);
      return Promise.resolve(row);
    },
    findAllEvents: () => Promise.resolve([...events]),
    findEvent: (id: string) =>
      Promise.resolve(events.find((e) => e.id === id) ?? null),
    updateEvent: (id: string, data: Record<string, unknown>) =>
      Promise.resolve(Object.assign(find(events, id), data)),
    deleteEvent: (id: string) => Promise.resolve(remove(events, id)),
  };
}

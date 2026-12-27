import type { CustomMeasureRow } from './custom-measure-row.js';

/** Solo para tests: SettingsRepository en memoria. */
export function memorySettingsRepository() {
  const rows = new Map<string, { value: unknown; updatedAt: Date }>();
  const id = (profileId: string, key: string) => `${profileId}/${key}`;
  const measures = new Map<string, CustomMeasureRow[]>();
  return {
    getValue: (profileId: string, key: string) =>
      Promise.resolve(rows.get(id(profileId, key))?.value ?? null),
    getUpdatedAt: (profileId: string, key: string) =>
      Promise.resolve(rows.get(id(profileId, key))?.updatedAt ?? null),
    setValue: (profileId: string, key: string, value: unknown) => {
      rows.set(id(profileId, key), { value, updatedAt: new Date() });
      return Promise.resolve();
    },
    mergeValue: (
      profileId: string,
      key: string,
      entries: Record<string, unknown>,
    ) => {
      const before = rows.get(id(profileId, key))?.value as object | undefined;
      rows.set(id(profileId, key), {
        value: { ...before, ...entries },
        updatedAt: new Date(),
      });
      return Promise.resolve();
    },
    removeEntry: (profileId: string, key: string, entry: string) => {
      const row = rows.get(id(profileId, key));
      if (row) {
        const { [entry]: _removed, ...rest } = row.value as Record<
          string,
          unknown
        >;
        void _removed;
        rows.set(id(profileId, key), { value: rest, updatedAt: new Date() });
      }
      return Promise.resolve();
    },
    listCustomMeasures: (profileId: string) =>
      Promise.resolve([...(measures.get(profileId) ?? [])]),
    createCustomMeasure: (profileId: string, row: CustomMeasureRow) => {
      measures.set(profileId, [...(measures.get(profileId) ?? []), row]);
      return Promise.resolve(row);
    },
    updateCustomMeasure: (
      profileId: string,
      measureId: string,
      data: Partial<Omit<CustomMeasureRow, 'id'>>,
    ) => {
      const row = (measures.get(profileId) ?? []).find(
        (m) => m.id === measureId,
      );
      if (!row) return Promise.resolve(null);
      Object.assign(row, data);
      return Promise.resolve(row);
    },
    findAllByKey: (key: string) =>
      Promise.resolve(
        [...rows.entries()]
          .filter(([k]) => k.endsWith(`/${key}`))
          .map(([k, row]) => ({
            profileId: k.slice(0, -key.length - 1),
            value: row.value,
          })),
      ),
  };
}

/** Solo para tests: SettingsRepository en memoria. */
export function memorySettingsRepository() {
  const rows = new Map<string, { value: unknown; updatedAt: Date }>();
  const id = (profileId: string, key: string) => `${profileId}/${key}`;
  return {
    getValue: (profileId: string, key: string) =>
      Promise.resolve(rows.get(id(profileId, key))?.value ?? null),
    getUpdatedAt: (profileId: string, key: string) =>
      Promise.resolve(rows.get(id(profileId, key))?.updatedAt ?? null),
    setValue: (profileId: string, key: string, value: unknown) => {
      rows.set(id(profileId, key), { value, updatedAt: new Date() });
      return Promise.resolve();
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

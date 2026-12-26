/** Solo para tests: BackupStateRepository en memoria. */
export function memoryBackupStateRepository(lastAt: Date | null = null) {
  let warnedAt: Date | null = null;
  return {
    record: (date: Date) => {
      lastAt = date;
    },
    lastAt: () => Promise.resolve(lastAt),
    claimWarning: (now: Date, limit: Date) => {
      if (!lastAt || lastAt >= limit || (warnedAt && warnedAt >= limit)) {
        return Promise.resolve(null);
      }
      warnedAt = now;
      return Promise.resolve(lastAt);
    },
  };
}

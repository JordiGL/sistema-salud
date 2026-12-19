// Seguro de la base de datos (MEJORAS-26): lo que borra o rehace tablas solo vale en local.
// Sin dependencias: lo usan prisma.config.ts y los comandos `db:*`.

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/** Si la dirección apunta a este ordenador. Ante la duda (vacía, rara o remota), no. */
export function isLocalUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    // `?host=` cambia el servidor al que se conecta, diga lo que diga la dirección.
    return (
      LOCAL_HOSTS.includes(parsed.hostname) && !parsed.searchParams.has('host')
    );
  } catch {
    return false;
  }
}

/** Órdenes de Prisma que pueden borrar datos. `migrate deploy` y `status` no están. */
const DESTRUCTIVE = [
  ['migrate', 'dev'],
  ['migrate', 'reset'],
  ['db', 'push'],
  ['db', 'execute'],
];

export function isDestructive(argv: readonly string[]): boolean {
  return DESTRUCTIVE.some(([group, action]) =>
    argv.some((arg, i) => arg === group && argv[i + 1] === action),
  );
}

/** Lanza si se intenta una orden que borra datos contra una base que no es local. */
export function assertSafeCommand(
  argv: readonly string[],
  url: string | undefined,
): void {
  if (isDestructive(argv) && !isLocalUrl(url)) {
    throw new Error(
      'Bloqueado: esta orden puede borrar datos y la base no es local. ' +
        'Para crear una migración usa `npm run db:migrate -- --name <nombre>`.',
    );
  }
}

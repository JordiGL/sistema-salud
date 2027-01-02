// Restaura una copia hecha con `npm run backup`.
// Uso (desde api-app):  npm run restore -- backups/backup-....json            (solo muestra qué haría)
//                       npm run restore -- backups/backup-....json --confirm  (lo hace)
//
// Solo AÑADE lo que falta: los registros que ya existen (mismo id) no se tocan ni se borran.
// Para volver exactamente al estado de la copia en una base de datos con otros datos,
// primero hay que vaciar las tablas a mano.
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, Prisma } from '../src/generated/prisma/client.js';
import { decryptBackup } from './backup-files.js';

// Las filas tal cual salen de la base (backup.ts), con las fechas en texto.
type Row<T> = T & { [column: string]: unknown };
interface Backup {
  app: string;
  version: number;
  createdAt: string;
  tables: {
    users: Row<Prisma.UserCreateManyInput>[];
    profiles: Row<Prisma.ProfileCreateManyInput>[];
    profileMembers: Row<Prisma.ProfileMemberCreateManyInput>[];
    profileAlerts: Row<Prisma.ProfileAlertCreateManyInput>[];
    userModules: Row<Prisma.UserModuleCreateManyInput>[];
    healthMetrics: Row<Prisma.HealthMetricCreateManyInput>[];
    healthEvents: Row<Prisma.HealthEventCreateManyInput>[];
    settings: Row<Prisma.SettingCreateManyInput>[];
    pushSubscriptions: Row<Prisma.PushSubscriptionCreateManyInput>[];
    // Las copias anteriores a las huellas y a las bases no las tienen.
    passkeys?: Row<Prisma.PasskeyCreateManyInput>[];
    devices?: Row<Prisma.DeviceCreateManyInput>[];
    customMeasures?: Row<Prisma.CustomMeasureCreateManyInput>[];
  };
}

const [file, flag] = process.argv.slice(2);
if (!file) {
  console.error(
    'Indica el archivo: npm run restore -- backups/backup-....json [--confirm]',
  );
  process.exit(1);
}
const confirm = flag === '--confirm';

try {
  process.loadEnvFile();
} catch {
  // Sin .env: las variables tienen que venir del entorno.
}

// Las copias .enc se descifran con BACKUP_PASSWORD.
const text = file.endsWith('.enc')
  ? decryptBackup(readFileSync(file), process.env.BACKUP_PASSWORD ?? '')
  : readFileSync(file, 'utf8');
const backup = JSON.parse(text) as Backup;
if (backup.app !== 'vital.ai' || backup.version !== 2) {
  // Las copias de versión 1 son de antes de los perfiles: no encajan en las tablas actuales.
  console.error(
    'El archivo no es una copia de Vital.ai compatible (hace falta la versión 2).',
  );
  process.exit(1);
}
const {
  users,
  profiles,
  profileMembers,
  profileAlerts,
  userModules,
  healthMetrics,
  healthEvents,
  settings,
  pushSubscriptions,
  passkeys = [],
  devices = [],
  customMeasures = [],
} = backup.tables;

console.log(`Copia del ${backup.createdAt}:`);
for (const [table, rows] of Object.entries(backup.tables))
  console.log(`  ${table}: ${rows.length}`);

if (!confirm) {
  console.log(
    '\nNo se ha cambiado nada. Para restaurar, repite el comando con --confirm.',
  );
  process.exit(0);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL,
  }),
});

// skipDuplicates: lo que ya existe se queda como está. En orden: primero lo que otros referencian.
const results = await prisma.$transaction([
  prisma.user.createMany({ data: users, skipDuplicates: true }),
  prisma.profile.createMany({ data: profiles, skipDuplicates: true }),
  prisma.profileMember.createMany({
    data: profileMembers,
    skipDuplicates: true,
  }),
  prisma.profileAlert.createMany({ data: profileAlerts, skipDuplicates: true }),
  prisma.userModule.createMany({ data: userModules, skipDuplicates: true }),
  // Antes que las mediciones, que dicen de qué base vienen.
  prisma.device.createMany({
    // Una columna JSON vacía no se puede escribir como null: se omite.
    data: devices.map(({ nearby, band, peripherals, ...device }) => {
      // Las copias de antes de `peripherals` llevan una sola banda en `band`.
      const list =
        peripherals ??
        (band && [{ id: randomUUID(), type: 'heart', ...band, paused: false }]);
      return {
        ...device,
        ...(nearby ? { nearby } : {}),
        ...(list ? { peripherals: list } : {}),
      };
    }),
    skipDuplicates: true,
  }),
  // Antes que las mediciones, que llevan sus valores con la clave de la medida.
  prisma.customMeasure.createMany({
    data: customMeasures,
    skipDuplicates: true,
  }),
  prisma.healthMetric.createMany({
    // Una columna JSON vacía no se puede escribir como null: se omite.
    data: healthMetrics.map(({ values, sources, ...metric }) => ({
      ...metric,
      ...(values ? { values } : {}),
      ...(sources ? { sources } : {}),
    })),
    skipDuplicates: true,
  }),
  prisma.healthEvent.createMany({ data: healthEvents, skipDuplicates: true }),
  prisma.setting.createMany({
    data: settings,
    skipDuplicates: true,
  }),
  prisma.pushSubscription.createMany({
    data: pushSubscriptions,
    skipDuplicates: true,
  }),
  prisma.passkey.createMany({ data: passkeys, skipDuplicates: true }),
]);
await prisma.$disconnect();

const names = [
  'users',
  'profiles',
  'profileMembers',
  'profileAlerts',
  'userModules',
  'devices',
  'customMeasures',
  'healthMetrics',
  'healthEvents',
  'settings',
  'pushSubscriptions',
  'passkeys',
];
console.log('\nAñadidos:');
results.forEach((r, i) => console.log(`  ${names[i]}: ${r.count}`));

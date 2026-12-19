// Mete los datos ficticios en la base local si está vacía. Lo ejecuta `npm run db:up`.
import { createHash, randomBytes } from 'node:crypto';
import * as bcrypt from 'bcrypt';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { isLocalUrl } from './local-db-guard.js';
import { seedData, SEED_PASSWORD } from './seed-data.js';

// No carga ningún `.env`: la dirección la pone quien lo llama, y tiene que ser local.
const url = process.env.DATABASE_URL;
if (!isLocalUrl(url)) {
  console.error('Los datos ficticios solo se meten en una base local.');
  process.exit(1);
}
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: url }),
});

if ((await prisma.user.count()) > 0) {
  console.log('La base ya tiene datos: no se toca.');
} else {
  const data = seedData(new Date());
  const password = await bcrypt.hash(SEED_PASSWORD, 10);
  // Un token que nadie conoce: la base de prueba sale en la web, pero no puede enviar nada.
  const tokenHash = () =>
    createHash('sha256').update(randomBytes(32)).digest('hex');
  await prisma.$transaction([
    prisma.user.createMany({
      data: data.users.map((u) => ({ ...u, password })),
    }),
    prisma.profile.createMany({ data: data.profiles }),
    prisma.profileMember.createMany({ data: data.members }),
    prisma.customMeasure.createMany({
      data: data.customMeasures.map((m) => ({
        ...m,
        profileId: data.profiles[0].id,
      })),
    }),
    prisma.setting.createMany({ data: data.settings as never }),
    prisma.device.createMany({
      data: data.devices.map((d) => ({ ...d, tokenHash: tokenHash() })),
    }),
    prisma.healthMetric.createMany({ data: data.metrics }),
    prisma.healthEvent.createMany({ data: data.events }),
  ]);
  console.log(
    `Datos ficticios creados: ${data.metrics.length} registros y ${data.events.length} eventos.\n` +
      `Entra con ${data.users.map((u) => u.email).join(', ')} · contraseña: ${SEED_PASSWORD}`,
  );
}
await prisma.$disconnect();

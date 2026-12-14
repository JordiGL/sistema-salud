// Bases en casa (MEJORAS-11) desde la línea de órdenes, mientras no haya pantalla en la web.
// Uso (desde api-app):
//   npm run device -- list                        perfiles y sus bases
//   npm run device -- add <id-del-perfil> "Casa"  da de alta una base y muestra su token
//   npm run device -- revoke <id-de-la-base>      su token deja de valer
// Toca la base de datos del .env.
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import {
  hashDeviceToken,
  newDeviceToken,
} from '../src/devices/business/device-token.js';

process.loadEnvFile();
const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL,
  }),
});

const [command, id, name] = process.argv.slice(2);

async function main() {
  if (command === 'list') {
    const profiles = await prisma.profile.findMany({
      orderBy: { createdAt: 'asc' },
      include: { devices: { where: { revokedAt: null } } },
    });
    for (const p of profiles) {
      console.log(`${p.id}  ${p.name}`);
      for (const d of p.devices) {
        const seen = d.lastSeenAt?.toISOString() ?? 'nunca';
        console.log(`    base ${d.id}  ${d.name}  · conectada: ${seen}`);
      }
    }
  } else if (command === 'add' && id && name?.trim()) {
    const token = newDeviceToken();
    const profile = await prisma.profile.findUniqueOrThrow({ where: { id } });
    await prisma.device.create({
      data: {
        profileId: id,
        name: name.trim().slice(0, 60),
        tokenHash: hashDeviceToken(token),
      },
    });
    console.log(`Base «${name.trim()}» creada en el perfil «${profile.name}».`);
    console.log('Token (solo se muestra ahora; va en /etc/vitalai/base.toml):');
    console.log(token);
  } else if (command === 'revoke' && id) {
    await prisma.device.update({
      where: { id },
      data: { revokedAt: new Date() },
    });
    console.log('Base revocada.');
  } else {
    console.log(
      'Uso: npm run device -- list | add <perfil> <nombre> | revoke <base>',
    );
  }
}

await main().finally(() => prisma.$disconnect());

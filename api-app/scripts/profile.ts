// Exportar o borrar un perfil concreto (por ejemplo, si un familiar deja de usar la app).
// Uso (desde api-app):
//   npm run profile -- list                  perfiles, con sus miembros y cuántos datos tienen
//   npm run profile -- export <id>           sus datos a api-app/backups/ (fuera de git)
//   npm run profile -- delete <id> --yes     lo exporta y después lo borra con todos sus datos
// Toca la base de datos del .env: con la de producción, borrar no se puede deshacer
// (salvo restaurando una copia).
import { mkdirSync, writeFileSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

process.loadEnvFile();
const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL,
  }),
});

const [command, id, flag] = process.argv.slice(2);

async function list() {
  const profiles = await prisma.profile.findMany({
    orderBy: { createdAt: 'asc' },
    include: {
      members: { include: { user: { select: { email: true } } } },
      _count: { select: { metrics: true, events: true } },
    },
  });
  for (const p of profiles) {
    const members = p.members
      .map((m) => `${m.user.email} (${m.role})`)
      .join(', ');
    console.log(
      `${p.id}  ${p.name}  · ${p._count.metrics} mediciones, ${p._count.events} eventos  · ${members}`,
    );
  }
}

/** Guarda en backups/ todo lo del perfil; devuelve el archivo. */
async function exportProfile(profileId: string) {
  const profile = await prisma.profile.findUnique({ where: { id: profileId } });
  if (!profile) throw new Error(`No existe el perfil ${profileId}`);
  const [members, metrics, events, settings, customMeasures] =
    await Promise.all([
      prisma.profileMember.findMany({
        where: { profileId },
        include: { user: { select: { email: true, name: true } }, alert: true },
      }),
      prisma.healthMetric.findMany({
        where: { profileId },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.healthEvent.findMany({
        where: { profileId },
        orderBy: { date: 'asc' },
      }),
      prisma.setting.findMany({ where: { profileId } }),
      prisma.customMeasure.findMany({ where: { profileId } }),
    ]);
  const data = {
    app: 'vital.ai',
    kind: 'profile',
    createdAt: new Date().toISOString(),
    profile,
    members,
    metrics,
    events,
    settings,
    customMeasures,
  };
  mkdirSync('backups', { recursive: true });
  const safeName = profile.name.replace(/[^\p{L}\p{N}-]+/gu, '_').slice(0, 40);
  const file = `backups/profile-${safeName}-${data.createdAt.replace(/[:.]/g, '-')}.json`;
  writeFileSync(file, JSON.stringify(data, null, 2));
  console.log(`Perfil «${profile.name}» exportado en api-app/${file}`);
  console.log(
    `  ${metrics.length} mediciones, ${events.length} eventos, ${members.length} miembros`,
  );
  return profile;
}

try {
  if (command === 'list') {
    await list();
  } else if (command === 'export' && id) {
    await exportProfile(id);
  } else if (command === 'delete' && id) {
    if (flag !== '--yes') {
      console.error(
        'Borrar no se puede deshacer. Repite con --yes para confirmarlo.',
      );
      process.exitCode = 1;
    } else {
      // Siempre con una copia antes.
      const profile = await exportProfile(id);
      // Las mediciones, eventos, ajustes, miembros y avisos se borran con él (en cascada).
      await prisma.profile.delete({ where: { id } });
      console.log(`Perfil «${profile.name}» borrado con todos sus datos.`);
    }
  } else {
    console.error(
      'Uso: npm run profile -- list | export <id> | delete <id> --yes',
    );
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}

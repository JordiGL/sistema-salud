-- Varias cuentas y perfiles (MEJORAS-12, fase 1).
-- Los datos que ya hay pasan a un perfil "Principal" cuyo dueño es la cuenta existente
-- (la más antigua), que además queda como administradora y con alertas y recordatorios
-- activados, como hasta ahora.

-- Cuentas
ALTER TABLE "User" ADD COLUMN "name" TEXT,
ADD COLUMN "isAdmin" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "disabledAt" TIMESTAMP(3),
ADD COLUMN "lastLoginAt" TIMESTAMP(3),
ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "tempPasswordExpiresAt" TIMESTAMP(3);

-- Tablas nuevas
CREATE TABLE "profiles" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "profiles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "profile_members" (
    "profileId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "profile_members_pkey" PRIMARY KEY ("profileId","userId")
);

CREATE TABLE "profile_alerts" (
    "profileId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "alerts" BOOLEAN NOT NULL DEFAULT false,
    "reminders" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "profile_alerts_pkey" PRIMARY KEY ("profileId","userId")
);

CREATE TABLE "user_modules" (
    "userId" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    CONSTRAINT "user_modules_pkey" PRIMARY KEY ("userId","module")
);

-- Columnas nuevas, primero sin NOT NULL para poder rellenarlas
ALTER TABLE "health_metrics" ADD COLUMN "profileId" TEXT;
ALTER TABLE "health_events" ADD COLUMN "profileId" TEXT;
ALTER TABLE "Setting" ADD COLUMN "profileId" TEXT;
ALTER TABLE "push_subscriptions" ADD COLUMN "userId" TEXT;

-- Datos existentes
DO $$
DECLARE
  owner_id TEXT;
  profile_id TEXT := gen_random_uuid()::text;
BEGIN
  SELECT "id" INTO owner_id FROM "User" ORDER BY "createdAt" ASC LIMIT 1;

  IF owner_id IS NOT NULL
     OR EXISTS (SELECT 1 FROM "health_metrics")
     OR EXISTS (SELECT 1 FROM "health_events")
     OR EXISTS (SELECT 1 FROM "Setting") THEN
    INSERT INTO "profiles" ("id", "name") VALUES (profile_id, 'Principal');
    UPDATE "health_metrics" SET "profileId" = profile_id;
    UPDATE "health_events" SET "profileId" = profile_id;
    UPDATE "Setting" SET "profileId" = profile_id;
  END IF;

  IF owner_id IS NOT NULL THEN
    UPDATE "User" SET "isAdmin" = true WHERE "id" = owner_id;
    INSERT INTO "profile_members" ("profileId", "userId", "role")
      VALUES (profile_id, owner_id, 'owner');
    INSERT INTO "profile_alerts" ("profileId", "userId", "alerts", "reminders")
      VALUES (profile_id, owner_id, true, true);
    UPDATE "push_subscriptions" SET "userId" = owner_id;
  END IF;
END $$;

-- Sin cuenta a la que asignarlas, las suscripciones no sirven
DELETE FROM "push_subscriptions" WHERE "userId" IS NULL;

ALTER TABLE "health_metrics" ALTER COLUMN "profileId" SET NOT NULL;
ALTER TABLE "health_events" ALTER COLUMN "profileId" SET NOT NULL;
ALTER TABLE "Setting" ALTER COLUMN "profileId" SET NOT NULL;
ALTER TABLE "push_subscriptions" ALTER COLUMN "userId" SET NOT NULL;

-- La configuración pasa a ser por perfil
ALTER TABLE "Setting" DROP CONSTRAINT "Setting_pkey",
ADD CONSTRAINT "Setting_pkey" PRIMARY KEY ("profileId", "key");

-- Índices: las consultas filtran siempre por perfil
DROP INDEX "health_metrics_createdAt_idx";
DROP INDEX "health_events_date_idx";
CREATE INDEX "health_metrics_profileId_createdAt_idx" ON "health_metrics"("profileId", "createdAt");
CREATE INDEX "health_events_profileId_date_idx" ON "health_events"("profileId", "date");
CREATE INDEX "profile_members_userId_idx" ON "profile_members"("userId");
CREATE INDEX "push_subscriptions_userId_idx" ON "push_subscriptions"("userId");

-- Claves foráneas
ALTER TABLE "health_metrics" ADD CONSTRAINT "health_metrics_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "health_events" ADD CONSTRAINT "health_events_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "profile_members" ADD CONSTRAINT "profile_members_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "profile_members" ADD CONSTRAINT "profile_members_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "profile_alerts" ADD CONSTRAINT "profile_alerts_profileId_userId_fkey" FOREIGN KEY ("profileId", "userId") REFERENCES "profile_members"("profileId", "userId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_modules" ADD CONSTRAINT "user_modules_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Setting" ADD CONSTRAINT "Setting_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row Level Security sin políticas, como el resto de tablas (ver 20261203100000)
ALTER TABLE "profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "profile_members" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "profile_alerts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_modules" ENABLE ROW LEVEL SECURITY;

-- Bases en casa (MEJORAS-11): envían mediciones a un perfil con su propio token.
CREATE TABLE "devices" (
  "id" TEXT NOT NULL,
  "profileId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastSeenAt" TIMESTAMP(3),
  "lastReadingAt" TIMESTAMP(3),
  "battery" INTEGER,
  "revokedAt" TIMESTAMP(3),
  CONSTRAINT "devices_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "devices_tokenHash_key" ON "devices"("tokenHash");
CREATE INDEX "devices_profileId_idx" ON "devices"("profileId");

ALTER TABLE "devices" ADD CONSTRAINT "devices_profileId_fkey"
  FOREIGN KEY ("profileId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "health_metrics" ADD COLUMN "deviceId" TEXT;
ALTER TABLE "health_metrics" ADD CONSTRAINT "health_metrics_deviceId_fkey"
  FOREIGN KEY ("deviceId") REFERENCES "devices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Como el resto de tablas: la Data API de Supabase no puede leer ni escribir.
ALTER TABLE "devices" ENABLE ROW LEVEL SECURITY;

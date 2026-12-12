-- Entrar con la huella (MEJORAS-16): claves públicas de cada dispositivo.
CREATE TABLE "passkeys" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "publicKey" TEXT NOT NULL,
  "counter" INTEGER NOT NULL DEFAULT 0,
  "transports" TEXT[],
  "deviceName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastUsedAt" TIMESTAMP(3),
  CONSTRAINT "passkeys_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "passkeys_userId_idx" ON "passkeys"("userId");

ALTER TABLE "passkeys" ADD CONSTRAINT "passkeys_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Como el resto de tablas: la Data API de Supabase no puede leer ni escribir.
ALTER TABLE "passkeys" ENABLE ROW LEVEL SECURITY;

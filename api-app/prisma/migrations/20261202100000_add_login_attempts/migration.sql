-- Intentos de inicio de sesión, para limitar la fuerza bruta entre todas las instancias de Vercel.
CREATE TABLE "login_attempts" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "login_attempts_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "login_attempts_key_createdAt_idx" ON "login_attempts"("key", "createdAt");

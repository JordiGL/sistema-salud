-- Versión de sesión: al cerrar sesión se incrementa y los tokens anteriores dejan de valer.
ALTER TABLE "User" ADD COLUMN "sessionVersion" INTEGER NOT NULL DEFAULT 0;

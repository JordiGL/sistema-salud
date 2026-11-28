-- Elimina lo que ya no se usa: resúmenes de Gemini, tablas de opciones
-- (la web usa sus propias listas) y campos de eventos que nunca se rellenan.
DROP TABLE "DailyBriefing";
DROP TABLE "ContextOption";
DROP TABLE "LocationOption";

ALTER TABLE "health_events" DROP COLUMN "severity",
DROP COLUMN "medication";

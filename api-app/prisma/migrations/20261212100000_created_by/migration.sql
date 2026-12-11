-- Quién apuntó cada medición y cada evento. Los anteriores quedan sin autor.
ALTER TABLE "health_metrics" ADD COLUMN IF NOT EXISTS "createdById" TEXT;
ALTER TABLE "health_events" ADD COLUMN IF NOT EXISTS "createdById" TEXT;

ALTER TABLE "health_metrics" ADD CONSTRAINT "health_metrics_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "health_events" ADD CONSTRAINT "health_events_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

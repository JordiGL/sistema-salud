-- Índices por fecha: los registros y los eventos se piden siempre ordenados por ella.
CREATE INDEX IF NOT EXISTS "health_metrics_createdAt_idx" ON "health_metrics"("createdAt");
CREATE INDEX IF NOT EXISTS "health_events_date_idx" ON "health_events"("date");

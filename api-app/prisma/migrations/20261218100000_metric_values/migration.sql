-- Medidas nuevas (glucosa, temperatura…): sus valores van en un JSON del registro.
ALTER TABLE "health_metrics" ADD COLUMN "values" JSONB;

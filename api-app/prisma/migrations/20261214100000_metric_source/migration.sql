-- De dónde viene cada medición (MEJORAS-21): a mano, de un aparato Bluetooth o de una base.
ALTER TABLE "health_metrics" ADD COLUMN "source" TEXT NOT NULL DEFAULT 'manual';
ALTER TABLE "health_metrics" ADD COLUMN "sourceName" TEXT;

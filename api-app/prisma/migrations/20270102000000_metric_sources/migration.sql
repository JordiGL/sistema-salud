-- Qué aparato midió cada valor: `{ "glucose": "Contour" }`. Solo añade: se aplica antes de publicar el código.
ALTER TABLE "health_metrics" ADD COLUMN "sources" JSONB;

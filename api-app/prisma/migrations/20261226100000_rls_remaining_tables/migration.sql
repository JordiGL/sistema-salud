-- Como el resto de tablas (20261203100000): la Data API de Supabase no puede leer ni escribir.
-- Estas dos se crearon sin ello. scripts/migrations.spec.ts comprueba que no vuelva a pasar.
ALTER TABLE "custom_measures" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "device_pairings" ENABLE ROW LEVEL SECURITY;

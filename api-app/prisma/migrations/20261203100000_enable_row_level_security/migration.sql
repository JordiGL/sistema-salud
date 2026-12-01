-- Row Level Security en todas las tablas, sin políticas: la Data API de Supabase
-- (claves anon / authenticated) no puede leer ni escribir nada.
-- La app entra con el usuario dueño de las tablas (postgres), que no pasa por RLS.
ALTER TABLE "health_metrics" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "health_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Setting" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "push_subscriptions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "login_attempts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "_prisma_migrations" ENABLE ROW LEVEL SECURITY;

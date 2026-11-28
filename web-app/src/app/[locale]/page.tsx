import { redirect } from 'next/navigation';
import { getSessionToken } from '@/lib/session';
import { fetchWithSession } from '@/lib/server-api';
import { DEFAULT_THRESHOLDS, type ThresholdConfig } from '@/types/thresholds';
import type { HealthEvent, Metric } from '@/types/metrics';
import { Dashboard } from '@/components/dashboard/Dashboard';

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;

  // Los datos de salud solo se muestran con sesión iniciada.
  if (!(await getSessionToken())) redirect(`/${locale}/login`);

  const [metrics, events, thresholds] = await Promise.all([
    fetchWithSession<Metric[]>('/metrics', locale),
    fetchWithSession<HealthEvent[]>('/metrics/events', locale),
    fetchWithSession<ThresholdConfig>('/settings/thresholds', locale).catch((error: unknown) => {
      // La redirección al login no se debe tragar; otros errores usan los umbrales por defecto.
      if (error instanceof Error && error.message.startsWith('API ')) return DEFAULT_THRESHOLDS;
      throw error;
    }),
  ]);

  return (
    <main>
      <Dashboard initialMetrics={metrics} initialEvents={events} initialThresholds={thresholds} isAuthenticated />
    </main>
  );
}

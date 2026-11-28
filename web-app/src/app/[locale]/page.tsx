import { metricApi, thresholdsApi } from '@/lib/api';
import { getSessionToken } from '@/lib/session';
import { DEFAULT_THRESHOLDS } from '@/types/thresholds';
import { Dashboard } from '@/components/dashboard/Dashboard';

export default async function Home() {
  const [metrics, events, thresholds, token] = await Promise.all([
    metricApi.getAll(),
    metricApi.getEvents(),
    thresholdsApi.get().catch(() => DEFAULT_THRESHOLDS),
    getSessionToken(),
  ]);

  return (
    <main>
      <Dashboard
        initialMetrics={metrics}
        initialEvents={events}
        initialThresholds={thresholds}
        isAuthenticated={!!token}
      />
    </main>
  );
}

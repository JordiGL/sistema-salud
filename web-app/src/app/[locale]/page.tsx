import { metricApi } from '@/lib/api';
import { getSessionToken } from '@/lib/session';
import { Dashboard } from '@/components/dashboard/Dashboard';

export default async function Home() {
  const [metrics, events, token] = await Promise.all([
    metricApi.getAll(),
    metricApi.getEvents(),
    getSessionToken(),
  ]);

  return (
    <main>
      <Dashboard initialMetrics={metrics} initialEvents={events} isAuthenticated={!!token} />
    </main>
  );
}

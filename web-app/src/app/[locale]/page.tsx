import { metricApi } from '@/lib/api';
import { getSessionToken } from '@/lib/session';
import { Dashboard } from '@/components/dashboard/Dashboard';

export default async function Home() {
  const [metrics, token] = await Promise.all([metricApi.getAll(), getSessionToken()]);

  return (
    <main>
      <Dashboard initialMetrics={metrics} isAuthenticated={!!token} />
    </main>
  );
}

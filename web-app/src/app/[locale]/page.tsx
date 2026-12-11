import { redirect } from 'next/navigation';
import { getSessionToken } from '@/lib/session';
import { loadProfileData } from '@/lib/server-api';
import { Dashboard } from '@/components/dashboard/Dashboard';
import { NoProfile } from '@/components/profiles/NoProfile';

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;

  // Los datos de salud solo se muestran con sesión iniciada.
  if (!(await getSessionToken())) redirect(`/${locale}/login`);

  const data = await loadProfileData(locale);
  if (!data.profile) return <main><NoProfile userId={data.userId} /></main>;

  return (
    <main>
      <Dashboard
        userId={data.userId}
        profile={data.profile}
        initialMetrics={data.metrics}
        initialEvents={data.events}
        initialThresholds={data.thresholds}
      />
    </main>
  );
}

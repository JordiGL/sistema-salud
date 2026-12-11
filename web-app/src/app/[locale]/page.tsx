import { redirect } from 'next/navigation';
import { getSessionToken } from '@/lib/session';
import { loadProfileData } from '@/lib/server-api';
import { PROFILE_PARAM, SETTINGS_PARAM, requestedProfile } from '@/lib/profile-choice';
import { SECTION_PARAM } from '@/lib/section';
import { Dashboard } from '@/components/dashboard/Dashboard';
import { NoProfile } from '@/components/profiles/NoProfile';

export default async function Home({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  const query = await searchParams;

  // Los datos de salud solo se muestran con sesión iniciada.
  if (!(await getSessionToken())) redirect(`/${locale}/login`);

  const requested = requestedProfile(query);
  const settingsParam = query[SETTINGS_PARAM];
  const settingsTab = typeof settingsParam === 'string' ? settingsParam : undefined;
  const sectionParam = query[SECTION_PARAM];
  const section = typeof sectionParam === 'string' ? sectionParam : undefined;
  const data = await loadProfileData(locale, requested);
  if (!data.profile) return <main><NoProfile userId={data.userId} /></main>;
  // Con varios perfiles, el abierto va siempre en la dirección: así la caché sin conexión
  // guarda cada uno por separado y nunca enseña los datos de uno con otro elegido.
  if (data.profiles.length > 1 && requested !== data.profile.id) {
    const next = new URLSearchParams({ [PROFILE_PARAM]: data.profile.id });
    // Sin perder a dónde iba (por ejemplo, a una pestaña de Ajustes).
    if (settingsTab) next.set(SETTINGS_PARAM, settingsTab);
    if (section) next.set(SECTION_PARAM, section);
    redirect(`/${locale}?${next.toString()}`);
  }

  return (
    <main>
      <Dashboard
        key={data.profile.id}
        openSettingsTab={settingsTab}
        initialSection={section}
        userId={data.userId}
        modules={data.modules}
        measures={data.measures}
        profile={data.profile}
        profiles={data.profiles}
        initialMetrics={data.metrics}
        initialEvents={data.events}
        initialThresholds={data.thresholds}
      />
    </main>
  );
}

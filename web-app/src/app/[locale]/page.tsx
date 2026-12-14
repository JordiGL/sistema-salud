import { redirect } from 'next/navigation';
import { getSessionToken } from '@/lib/session';
import { loadProfileData } from '@/lib/server-api';
import { PROFILE_PARAM, SETTINGS_PARAM, requestedProfile } from '@/lib/profile-choice';
import { NEW_ENTRY_PARAM, SECTION_PARAM, SETTINGS_TAB_PARAM, parseSettingsTab, settingsTabValue } from '@/lib/section';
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
  const one = (name: string) => (typeof query[name] === 'string' ? (query[name] as string) : undefined);

  // Enlace antiguo (?ajustes=account): se pasa a la dirección actual.
  const legacyTab = one(SETTINGS_PARAM);
  if (legacyTab !== undefined) {
    const next = new URLSearchParams();
    if (requested) next.set(PROFILE_PARAM, requested);
    next.set(SECTION_PARAM, 'ajustes');
    const tab = parseSettingsTab(legacyTab);
    if (tab) next.set(SETTINGS_TAB_PARAM, settingsTabValue(tab));
    redirect(`/${locale}?${next.toString()}`);
  }
  const settingsTab = one(SETTINGS_TAB_PARAM);
  const openNew = one(NEW_ENTRY_PARAM);
  const sectionParam = query[SECTION_PARAM];
  const section = typeof sectionParam === 'string' ? sectionParam : undefined;
  const data = await loadProfileData(locale, requested);
  if (!data.profile) return <main><NoProfile userId={data.userId} /></main>;
  // Con varios perfiles, el abierto va siempre en la dirección: así la caché sin conexión
  // guarda cada uno por separado y nunca enseña los datos de uno con otro elegido.
  if (data.profiles.length > 1 && requested !== data.profile.id) {
    const next = new URLSearchParams({ [PROFILE_PARAM]: data.profile.id });
    // Sin perder a dónde iba (por ejemplo, a una pestaña de Ajustes).
    if (section) next.set(SECTION_PARAM, section);
    if (settingsTab) next.set(SETTINGS_TAB_PARAM, settingsTab);
    if (openNew) next.set(NEW_ENTRY_PARAM, openNew);
    redirect(`/${locale}?${next.toString()}`);
  }

  return (
    <main>
      <Dashboard
        key={data.profile.id}
        settingsTab={settingsTab}
        openNewEntry={openNew !== undefined}
        initialSection={section}
        userId={data.userId}
        modules={data.modules}
        measures={data.measures}
        profile={data.profile}
        profiles={data.profiles}
        initialMetrics={data.metrics}
        initialEvents={data.events}
        initialOlderMetrics={data.olderMetrics}
        initialThresholds={data.thresholds}
      />
    </main>
  );
}

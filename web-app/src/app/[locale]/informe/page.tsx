import { redirect } from 'next/navigation';
import { getSessionToken } from '@/lib/session';
import { fetchWithSession, loadProfileData, profilePath } from '@/lib/server-api';
import { requestedProfile } from '@/lib/profile-choice';
import type { ReportTemplate } from '@/lib/api';
import { TEMPLATE_PARAM, parseReportParams, type ReportSection } from '@/lib/report';
import { CHART_MEASURE, onlyMeasures } from '@/lib/measures';
import { inLocale, isCustomKey } from '@/lib/custom-measures';
import { HealthReport } from '@/components/report/HealthReport';

/** Informe para el médico, preparado para imprimir o guardar en PDF desde el navegador. */
export default async function ReportPage({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  if (!(await getSessionToken())) redirect(`/${locale}/login`);

  const query = await searchParams;
  const { type, events: eventsMode, period, sections } = parseReportParams(query);
  const data = await loadProfileData(locale, requestedProfile(query), { allHistory: true });
  // Sin perfil o sin el módulo del informe, a la página principal.
  if (!data.profile || !data.modules.includes('report')) redirect(`/${locale}`);
  const { events, thresholds } = data;
  // Con plantilla, el informe lleva su nombre. Si ya no existe o no se puede leer, el de siempre.
  const templates = query[TEMPLATE_PARAM]
    ? await fetchWithSession<ReportTemplate[]>(profilePath(data.profile.id, '/settings/reports'), locale).catch((error: unknown) => {
        if (error instanceof Error && error.message.startsWith('API ')) return [];
        throw error;
      })
    : [];
  const title = templates.find((item) => item.id === query[TEMPLATE_PARAM])?.name;
  // Lo que el perfil ya no lleva no sale en el informe.
  const metrics = onlyMeasures(data.metrics, data.measures);
  const custom = inLocale(data.customMeasures.filter((m) => !m.archived && data.measures.includes(m.key)), locale);
  // Sin elegir nada, también salen las propias activas.
  const wanted: ReportSection[] = query.incluir ? sections : [...sections, ...custom.map((m) => m.key)];
  const shownSections = wanted.filter((s) =>
    s === 'events' ? true : isCustomKey(s) ? custom.some((m) => m.key === s) : data.measures.includes(CHART_MEASURE[s as keyof typeof CHART_MEASURE]),
  );

  return <HealthReport title={title} type={type} eventsMode={eventsMode} metrics={metrics} events={events} thresholds={thresholds} profileName={data.profiles.length > 1 ? data.profile.name : undefined} period={period} sections={shownSections} custom={custom} />;
}

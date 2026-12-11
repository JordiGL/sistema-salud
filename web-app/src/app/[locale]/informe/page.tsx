import { redirect } from 'next/navigation';
import { getSessionToken } from '@/lib/session';
import { loadProfileData } from '@/lib/server-api';
import { parseReportParams } from '@/lib/report';
import { HealthReport } from '@/components/report/HealthReport';

/** Informe para el médico, preparado para imprimir o guardar en PDF desde el navegador. */
export default async function ReportPage({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  if (!(await getSessionToken())) redirect(`/${locale}/login`);

  const { type, events: eventsMode, period, sections } = parseReportParams(await searchParams);
  const data = await loadProfileData(locale);
  if (!data.profile) redirect(`/${locale}`);
  const { metrics, events, thresholds } = data;

  return <HealthReport type={type} eventsMode={eventsMode} metrics={metrics} events={events} thresholds={thresholds} period={period} sections={sections} />;
}

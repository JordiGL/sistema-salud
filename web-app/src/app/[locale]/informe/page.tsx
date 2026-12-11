import { redirect } from 'next/navigation';
import { getSessionToken } from '@/lib/session';
import { fetchWithSession } from '@/lib/server-api';
import { DEFAULT_THRESHOLDS, type ThresholdConfig } from '@/types/thresholds';
import type { HealthEvent, Metric } from '@/types/metrics';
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
  // Todos los registros: el estado del peso depende también de los anteriores al periodo.
  const [metrics, events, thresholds] = await Promise.all([
    fetchWithSession<Metric[]>('/metrics', locale),
    fetchWithSession<HealthEvent[]>('/metrics/events', locale),
    fetchWithSession<ThresholdConfig>('/settings/thresholds', locale).catch((error: unknown) => {
      if (error instanceof Error && error.message.startsWith('API ')) return DEFAULT_THRESHOLDS;
      throw error;
    }),
  ]);

  return <HealthReport type={type} eventsMode={eventsMode} metrics={metrics} events={events} thresholds={thresholds} period={period} sections={sections} />;
}

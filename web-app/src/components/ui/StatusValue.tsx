import { AlertTriangle, AlertOctagon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { STATUS_COLORS, HealthStatus } from '@/lib/health-criteria';
import { worstStatus } from '@/lib/thresholds';

/** Icono de aviso o alerta, con texto oculto para lectores de pantalla. Nada si el estado es normal. */
function StatusIcon({ status }: { status: HealthStatus }) {
  const t = useTranslations('Status');
  if (status === 'normal') return null;

  const Icon = status === 'danger' ? AlertOctagon : AlertTriangle;
  return (
    <span className={`${STATUS_COLORS[status].text} inline-flex items-center`} title={t(status)}>
      <Icon size={12} aria-hidden="true" className="shrink-0" />
      <span className="sr-only">{t(status)}:</span>
    </span>
  );
}

/**
 * Valor de una métrica coloreado según su estado. En aviso o alerta añade un icono delante
 * y un texto oculto, para que el estado no dependa solo del color.
 */
export function StatusValue({ value, status }: { value: React.ReactNode; status: HealthStatus }) {
  return (
    <span className="inline-flex items-center gap-1">
      <StatusIcon status={status} />
      <span className={STATUS_COLORS[status].text}>{value}</span>
    </span>
  );
}

/** Tensión "sistólica/diastólica": un solo icono delante (el del peor estado) y cada número con su color. */
export function BloodPressureValue({ sys, dia, sysStatus, diaStatus, separatorClassName }: {
  sys: React.ReactNode;
  dia: React.ReactNode;
  sysStatus: HealthStatus;
  diaStatus: HealthStatus;
  separatorClassName?: string;
}) {
  return (
    <span className="inline-flex items-baseline gap-1">
      <span className="self-center inline-flex">
        <StatusIcon status={worstStatus([sysStatus, diaStatus])} />
      </span>
      <span>
        <span className={STATUS_COLORS[sysStatus].text}>{sys}</span>
        <span className={separatorClassName}>/</span>
        <span className={STATUS_COLORS[diaStatus].text}>{dia}</span>
      </span>
    </span>
  );
}

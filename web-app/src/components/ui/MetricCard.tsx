'use client';

import { keepCase } from '@/lib/keep-case';
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Metric } from '@/types/metrics';
import { Activity, Heart, Droplets, Scale, MapPin, TestTube, Ruler } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { overallStatus, parseBloodPressure } from '@/lib/thresholds';
import { useMetricStatuses } from '@/components/thresholds/ThresholdsContext';
import { StatusValue, BloodPressureValue } from '@/components/ui/StatusValue';
import { useMetricManager } from '@/hooks/useMetricManager';
import { EditMetricModal } from '@/components/modals/EditMetricModal';
import { DeleteMetricModal } from '@/components/modals/DeleteMetricModal';
import { CardActions, CardDate, StatusChip, STATUS_STRIPE } from '@/components/ui/card-parts';
import type { DataChange } from '@/types/metrics';
import { useItemMotion } from '@/lib/item-motion';
import { SourceMark } from '@/components/ui/SourceMark';
import { EXTRA_KEYS } from '@/lib/extra-measures';
import { isCustomKey } from '@/lib/custom-measures';
import { useCustomMeasures, useValueInfo } from '@/components/custom-measures-provider';
import { EXTRA_ICONS } from '@/components/extra-measure-icons';
import { useMeasureName } from '@/hooks/useMeasureName';
import { useModalTarget } from '@/hooks/useModalTarget';

interface MetricCardProps {
  data: Metric;
  onRefresh: (change?: DataChange) => void;
}

interface CardValue {
  key: string;
  icon: LucideIcon;
  label: ReactNode;
  value: ReactNode;
  unit: string;
  extra?: ReactNode;
  /** Icono del aparato con el que se midió. */
  mark?: ReactNode;
}

/**
 * Tarjeta de una medición: el primer valor (normalmente la tensión) en grande y el
 * resto en pastillas. La marca junto a la fecha lleva el color del peor estado.
 */
export function MetricCard({ data, onRefresh }: MetricCardProps) {
  const t = useTranslations();
  const { renderContext, renderLocation } = useMetricManager();
  const measureName = useMeasureName();
  const info = useValueInfo();
  const { custom } = useCustomMeasures();
  const deleting = useModalTarget<true>();
  const editing = useModalTarget<true>();
  const motion = useItemMotion(data.id);

  const statuses = useMetricStatuses(data.id);
  const status = overallStatus(statuses);
  const bp = parseBloodPressure(data.bloodPressure);

  const values: CardValue[] = [];
  if (data.bloodPressure) values.push({
    key: 'bp', icon: Activity, label: t('Form.bpLabel'), unit: 'mmHg',
    value: <BloodPressureValue sys={bp?.sys ?? 0} dia={bp?.dia ?? 0} sysStatus={statuses?.systolic ?? 'normal'} diaStatus={statuses?.diastolic ?? 'normal'} separatorClassName="text-muted-foreground font-light mx-0.5" />,
  });
  if (data.pulse) values.push({ key: 'pulse', icon: Heart, label: t('Form.pulseLabel'), unit: 'bpm', value: <StatusValue value={data.pulse} status={statuses?.pulse ?? 'normal'} />, mark: <SourceMark metric={data} value="pulse" /> });
  if (data.spo2) values.push({ key: 'spo2', icon: Droplets, label: keepCase(t('Form.spo2Label')), unit: '%', value: <StatusValue value={data.spo2} status={statuses?.spo2 ?? 'normal'} /> });
  if (data.ca125) values.push({ key: 'ca125', icon: TestTube, label: t('Form.ca125Label'), unit: 'U/mL', value: <StatusValue value={data.ca125} status={statuses?.ca125 ?? 'normal'} /> });
  if (data.weight) values.push({
    key: 'weight', icon: Scale, label: t('Form.weightLabel'), unit: 'kg',
    value: <StatusValue value={data.weight} status={statuses?.weight ?? 'normal'} />,
    extra: data.weightLocation ? renderLocation(data.weightLocation) : undefined,
  });
  for (const key of [...EXTRA_KEYS, ...custom.map((m) => m.key)]) {
    const value = data.values?.[key];
    if (value == null) continue;
    values.push({
      key, icon: isCustomKey(key) ? Ruler : EXTRA_ICONS[key], label: measureName(key), unit: info(key)?.unit ?? '',
      value: <StatusValue value={value} status={statuses?.[key] ?? 'normal'} />,
    });
  }
  const [main, ...rest] = values;

  return (
    <>
      <div className={`rounded-lg border border-border bg-card shadow-sm overflow-hidden ${motion}`}>
        <div className="p-4 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-col min-w-0">
              <CardDate date={new Date(data.createdAt)} authorId={data.createdById} color={STATUS_STRIPE[status]} />
              {main && (
                <>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-3xl font-bold tracking-tight">{main.value}</span>
                    <span className="text-sm text-muted-foreground">{main.unit}</span>
                    {main.mark}
                  </div>
                  <span className="text-xs text-muted-foreground flex items-center gap-1">
                    <main.icon size={12} /> {main.label}
                    {main.extra && <><MapPin size={10} className="ml-1" /> {main.extra}</>}
                  </span>
                </>
              )}
            </div>
            <div className="flex flex-col items-end gap-1">
              <CardActions onEdit={() => editing.show(true)} onDelete={() => deleting.show(true)} />
              <StatusChip status={status} />
            </div>
          </div>

          {rest.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {rest.map((it) => (
                <span key={it.key} title={typeof it.label === 'string' ? it.label : undefined} className="inline-flex items-center gap-1.5 rounded-md bg-muted px-2.5 py-1 text-sm">
                  <it.icon size={13} className="text-muted-foreground" aria-hidden />
                  <span className="sr-only">{it.label}</span>
                  <span className="font-bold">{it.value}</span>
                  <span className="text-xs text-muted-foreground">{it.unit}</span>
                  {it.mark}
                  {it.extra && <span className="text-xs text-muted-foreground flex items-center gap-0.5"><MapPin size={10} />{it.extra}</span>}
                </span>
              ))}
            </div>
          )}

          {(data.measurementContext || data.notes) && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
              {data.measurementContext && <span className="text-xs font-medium bg-muted px-2 py-0.5 rounded-md">{renderContext(data.measurementContext)}</span>}
              {data.notes && <span className="italic">{data.notes}</span>}
            </div>
          )}
        </div>
      </div>

      <DeleteMetricModal isOpen={deleting.isOpen} onClose={() => deleting.close()} record={data} onSuccess={onRefresh} />
      <EditMetricModal isOpen={editing.isOpen} onClose={() => editing.close()} metric={data} onSuccess={onRefresh} />
    </>
  );
}

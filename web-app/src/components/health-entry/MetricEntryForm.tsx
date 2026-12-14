'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Bluetooth } from 'lucide-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { metricSchema, MetricFormValues, MetricFormInput } from '@/lib/schemas';
import { metricApi, ApiError } from '@/lib/api';
import { newClientId } from '@/lib/client-id';
import { enqueue } from '@/lib/offline-queue';
import { HoldToClearButton } from './HoldToClearButton';
import { SaveButton } from './SaveButton';
import { MetricFields, NoValuesError } from './MetricFields';
import { Form } from '@/components/ui/form';
import { useMeasures } from '@/components/measures-provider';
import { MeasurePulse, type SensorResult } from './MeasurePulse';
import type { DataChange } from '@/types/metrics';
import { useSavedFlash } from '@/hooks/useSavedFlash';

const EMPTY_METRIC: MetricFormInput = {
  bloodPressure: '',
  pulse: '',
  spo2: '',
  ca125: '',
  weight: '',
  notes: '',
  measurementContext: '',
  weightLocation: '',
};

export function MetricEntryForm({ onSuccess }: { onSuccess: (change?: DataChange) => void }) {
  const t = useTranslations();

  const form = useForm<MetricFormInput, unknown, MetricFormValues>({
    resolver: zodResolver(metricSchema),
    defaultValues: EMPTY_METRIC,
  });

  const { saved: justSaved, flash } = useSavedFlash();

  // Pulso puesto por un aparato: mientras no se cambie a mano, la medición lleva su origen.
  const measures = useMeasures();
  const [sensor, setSensor] = useState<SensorResult | null>(null);
  const pulse = useWatch({ control: form.control, name: 'pulse' });
  const fromSensor = sensor !== null && pulse === String(sensor.value);

  const clear = () => {
    form.reset(EMPTY_METRIC);
    setSensor(null);
  };

  const onSubmit = async (data: MetricFormValues) => {
    // El mismo identificador en el primer envío y en los reintentos.
    const origin = sensor && data.pulse === sensor.value ? { source: 'bluetooth' as const, sourceName: sensor.name } : {};
    const entry = { ...data, ...origin, clientId: newClientId() };
    try {
      const saved = await metricApi.create(entry);
      clear();
      flash();
      toast.success(t('Toast.saveSuccess'));
      onSuccess(saved ? { kind: 'metric', saved } : undefined);
    } catch (err) {
      // Sin conexión: se guarda en el dispositivo con la hora actual y se enviará al volver la red.
      if (err instanceof ApiError && err.status === 0) {
        enqueue({ kind: 'metric', data: { ...entry, createdAt: new Date().toISOString() } });
        clear();
        toast.info(t('Offline.savedLocally'));
        return;
      }
      toast.error(err instanceof ApiError && err.message === 'UNAUTHORIZED' ? t('Toast.sessionExpired') : t('Toast.errorSaving'));
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <MetricFields control={form.control} />
        <NoValuesError control={form.control} />
        {fromSensor && (
          <p className="flex items-center justify-end gap-1.5 text-xs text-muted-foreground">
            <Bluetooth size={12} /> {t('Sensor.from', { name: sensor.name })}
          </p>
        )}
        <div className="flex flex-wrap gap-3 justify-end">
          {measures.includes('pulse') && (
            <MeasurePulse
              onResult={(result) => {
                setSensor(result);
                form.setValue('pulse', String(result.value), { shouldDirty: true, shouldValidate: form.formState.isSubmitted });
              }}
            />
          )}
          <HoldToClearButton title={t('Form.holdToClear')} onComplete={clear} />
          <SaveButton isSubmitting={form.formState.isSubmitting} saved={justSaved} label={t('History.save')} />
        </div>
      </form>
    </Form>
  );
}

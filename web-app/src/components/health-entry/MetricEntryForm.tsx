'use client';

import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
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

  const onSubmit = async (data: MetricFormValues) => {
    // El mismo identificador en el primer envío y en los reintentos.
    const entry = { ...data, clientId: newClientId() };
    try {
      const saved = await metricApi.create(entry);
      form.reset(EMPTY_METRIC);
      flash();
      toast.success(t('Toast.saveSuccess'));
      onSuccess(saved ? { kind: 'metric', saved } : undefined);
    } catch (err) {
      // Sin conexión: se guarda en el dispositivo con la hora actual y se enviará al volver la red.
      if (err instanceof ApiError && err.status === 0) {
        enqueue({ kind: 'metric', data: { ...entry, createdAt: new Date().toISOString() } });
        form.reset(EMPTY_METRIC);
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
        <div className="flex gap-3 justify-end">
          <HoldToClearButton title={t('Form.holdToClear')} onComplete={() => form.reset(EMPTY_METRIC)} />
          <SaveButton isSubmitting={form.formState.isSubmitting} saved={justSaved} label={t('History.save')} />
        </div>
      </form>
    </Form>
  );
}

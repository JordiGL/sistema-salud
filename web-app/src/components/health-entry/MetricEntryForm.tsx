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
import { MetricFields, NoValuesError, LABEL_CLASS } from './MetricFields';
import { Form, FormControl, FormField, FormItem, FormLabel } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { fromAppDateTime } from '@/lib/app-time';
import { EXTRA_KEYS } from '@/lib/extra-measures';
import { customOutOfRange } from '@/lib/custom-measures';
import { useCustomMeasures } from '@/components/custom-measures-provider';
import type { ProfileMeasure } from '@/lib/measures';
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
  custom: {},
  editDate: '',
  editTime: '',
};

/** Medidas que no se han elegido no llevan valor, aunque se hubiera escrito algo antes de quitarlas. */
function onlySelected(data: MetricFormValues, selected: readonly ProfileMeasure[]): MetricFormValues {
  const copy = { ...data };
  if (!selected.includes('bloodPressure')) copy.bloodPressure = '';
  for (const key of ['pulse', 'spo2', 'ca125', 'weight', ...EXTRA_KEYS] as const) {
    if (!selected.includes(key)) copy[key] = undefined;
  }
  if (!selected.includes('weight')) copy.weightLocation = '';
  copy.custom = Object.fromEntries(Object.entries(copy.custom ?? {}).filter(([id]) => selected.includes(`custom:${id}`)));
  return copy;
}

export function MetricEntryForm({ onSuccess, selected }: {
  onSuccess: (change?: DataChange) => void;
  /** Medidas elegidas en «Nuevo registro»; sin indicar, todas las del perfil. */
  selected?: readonly ProfileMeasure[];
}) {
  const t = useTranslations();

  const form = useForm<MetricFormInput, unknown, MetricFormValues>({
    resolver: zodResolver(metricSchema),
    defaultValues: EMPTY_METRIC,
  });

  const { saved: justSaved, flash } = useSavedFlash();

  // Pulso puesto por un aparato: mientras no se cambie a mano, la medición lleva su origen.
  const enabled = useMeasures();
  const measures = selected ? enabled.filter((m) => selected.includes(m)) : enabled;
  const [sensor, setSensor] = useState<SensorResult | null>(null);
  const pulse = useWatch({ control: form.control, name: 'pulse' });
  const fromSensor = sensor !== null && pulse === String(sensor.value);

  const clear = () => {
    form.reset(EMPTY_METRIC);
    setSensor(null);
  };

  const { custom } = useCustomMeasures();

  const onSubmit = async (data: MetricFormValues) => {
    // Los límites de las medidas propias los pone el usuario: se comprueban aquí.
    const bad = customOutOfRange(selected ? onlySelected(data, selected).custom : data.custom, custom);
    if (bad) {
      form.setError(`custom.${bad.id}`, { message: bad.message });
      return;
    }
    // El mismo identificador en el primer envío y en los reintentos.
    const origin = sensor && data.pulse === sensor.value ? { source: 'bluetooth' as const, sourceName: sensor.name } : {};
    // Fecha y hora opcionales: vacías, es ahora.
    const { editDate, editTime, createdAt: _ignored, ...fields } = selected ? onlySelected(data, selected) : data;
    void _ignored;
    const when = editDate ? { createdAt: fromAppDateTime(editDate, editTime) } : {};
    const entry = { ...fields, ...when, ...origin, clientId: newClientId() };
    try {
      const saved = await metricApi.create(entry);
      clear();
      flash();
      toast.success(t('Toast.saveSuccess'));
      onSuccess(saved ? { kind: 'metric', saved } : undefined);
    } catch (err) {
      // Sin conexión: se guarda en el dispositivo con la hora actual y se enviará al volver la red.
      if (err instanceof ApiError && err.status === 0) {
        enqueue({ kind: 'metric', data: { createdAt: new Date().toISOString(), ...entry } });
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
        <MetricFields control={form.control} selected={selected} />
        {selected && (
          <div className="grid grid-cols-2 gap-3 sm:w-80">
            <FormField control={form.control} name="editDate" render={({ field }) => (
              <FormItem>
                <FormLabel className={LABEL_CLASS}>{t('HealthEvents.date')}</FormLabel>
                <FormControl><Input type="date" className="bg-background border-input text-foreground" {...field} value={field.value || ''} /></FormControl>
              </FormItem>
            )} />
            <FormField control={form.control} name="editTime" render={({ field }) => (
              <FormItem>
                <FormLabel className={LABEL_CLASS}>{t('HealthEvents.time')}</FormLabel>
                <FormControl><Input type="time" className="bg-background border-input text-foreground" {...field} value={field.value || ''} /></FormControl>
              </FormItem>
            )} />
          </div>
        )}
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

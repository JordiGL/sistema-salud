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
import { Form, FormControl, FormField, FormItem, FormLabel } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { fromAppDateTime } from '@/lib/app-time';
import { EXTRA_KEYS } from '@/lib/extra-measures';
import { customOutOfRange } from '@/lib/custom-measures';
import { useCustomMeasures } from '@/components/custom-measures-provider';
import type { ProfileMeasure } from '@/lib/measures';
import { namesOf, readSources, type Readings } from '@/lib/source';
import { MeasurePulse } from './MeasurePulse';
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

/** Lo que se puede leer de un aparato. */
const READABLE = ['bloodPressure', 'pulse', 'spo2', 'glucose', 'temperature'] as const;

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

export function MetricEntryForm({ onSuccess, selected, onRemove, actions }: {
  onSuccess: (change?: DataChange) => void;
  /** Medidas elegidas en «Nuevo registro»; sin indicar, todas las del perfil. */
  selected?: readonly ProfileMeasure[];
  onRemove?: (measure: ProfileMeasure) => void;
  actions?: React.ReactNode;
}) {
  const t = useTranslations();

  const form = useForm<MetricFormInput, unknown, MetricFormValues>({
    resolver: zodResolver(metricSchema),
    defaultValues: EMPTY_METRIC,
  });

  const { saved: justSaved, flash } = useSavedFlash();

  // Valores puestos por un aparato: mientras no se cambien a mano, la medición lleva su origen.
  const [readings, setReadings] = useState<Readings>({});
  const values = useWatch({ control: form.control, name: READABLE });
  const devices = namesOf(
    readSources(readings, Object.fromEntries(READABLE.map((key, i) => [key, !selected || selected.includes(key) ? values[i] : '']))),
  );

  const clear = () => {
    form.reset(EMPTY_METRIC);
    setReadings({});
  };

  const { custom } = useCustomMeasures();

  const onSubmit = async (data: MetricFormValues) => {
    // Los límites de las medidas propias los pone el usuario: se comprueban aquí.
    const bad = customOutOfRange(selected ? onlySelected(data, selected).custom : data.custom, custom);
    if (bad) {
      form.setError(`custom.${bad.id}`, { message: bad.message });
      return;
    }
    // Fecha y hora opcionales: vacías, es ahora.
    const { editDate, editTime, createdAt: _ignored, ...fields } = selected ? onlySelected(data, selected) : data;
    void _ignored;
    const when = editDate ? { createdAt: fromAppDateTime(editDate, editTime) } : {};
    const sources = readSources(readings, fields);
    const sourceName = namesOf(sources);
    const origin = sourceName ? { source: 'bluetooth' as const, sourceName, sources } : {};
    // El mismo identificador en el primer envío y en los reintentos.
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
        <MetricFields
          control={form.control}
          selected={selected}
          onRemove={onRemove}
          actions={actions}
          onDeviceRead={(read) => setReadings((before) => ({ ...before, ...read }))}
          pulseAction={
            <MeasurePulse
              onResult={({ value, name }) => {
                setReadings((before) => ({ ...before, pulse: { value: String(value), name } }));
                form.setValue('pulse', String(value), { shouldDirty: true, shouldValidate: form.formState.isSubmitted });
              }}
            />
          }
        />
        {selected && (
          <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-3 sm:w-80">
            <FormField control={form.control} name="editDate" render={({ field }) => (
              <FormItem>
                <FormLabel>{t('HealthEvents.date')}</FormLabel>
                <FormControl><Input type="date" className="bg-background border-input text-foreground" {...field} value={field.value || ''} /></FormControl>
              </FormItem>
            )} />
            <FormField control={form.control} name="editTime" render={({ field }) => (
              <FormItem>
                <FormLabel>{t('HealthEvents.time')}</FormLabel>
                <FormControl><Input type="time" className="bg-background border-input text-foreground" {...field} value={field.value || ''} /></FormControl>
              </FormItem>
            )} />
          </div>
        )}
        <NoValuesError control={form.control} />
        {devices && (
          <p className="flex items-center justify-end gap-1.5 text-xs text-muted-foreground">
            <Bluetooth size={12} /> {t('Sensor.from', { name: devices })}
          </p>
        )}
        <div className="flex flex-wrap gap-3 justify-end">
          <HoldToClearButton title={t('Form.holdToClear')} onComplete={clear} />
          <SaveButton isSubmitting={form.formState.isSubmitting} saved={justSaved} label={t('History.save')} />
        </div>
      </form>
    </Form>
  );
}

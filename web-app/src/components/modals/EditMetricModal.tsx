'use client';

import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Loader2, Pencil } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { EXTRA_KEYS } from '@/lib/extra-measures';
import { customOutOfRange } from '@/lib/custom-measures';
import { useCustomMeasures } from '@/components/custom-measures-provider';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { metricSchema, MetricFormInput, MetricFormValues } from '@/lib/schemas';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { MetricFields, NoValuesError } from '@/components/health-entry/MetricFields';
import { MeasurePicker } from '@/components/health-entry/MeasurePicker';
import { useMeasures } from '@/components/measures-provider';
import { measureValue, type ProfileMeasure } from '@/lib/measures';
import { metricApi, ApiError } from '@/lib/api';
import { Metric } from '@/types/metrics';
import { fromAppDateTime, toAppDateTime } from '@/lib/app-time';
import { toast } from 'sonner';
import type { DataChange } from '@/types/metrics';

interface EditMetricModalProps {
  isOpen: boolean;
  onClose: () => void;
  metric: Metric;
  onSuccess: (change?: DataChange) => void;
}

export function EditMetricModal({ isOpen, onClose, metric, onSuccess }: EditMetricModalProps) {
  const t = useTranslations();
  const { custom } = useCustomMeasures();
  const enabled = useMeasures();
  // Solo salen las que este registro tiene; el resto se añade.
  const [selected, setSelected] = useState<ProfileMeasure[]>(() =>
    enabled.filter((m) => (measureValue(metric, m) ?? '') !== ''),
  );
  const available = enabled.filter((m) => !custom.some((c) => c.key === m && c.archived));

  const form = useForm<MetricFormInput, unknown, MetricFormValues>({
    resolver: zodResolver(metricSchema),
    defaultValues: {
      bloodPressure: '',
      pulse: '',
      spo2: '',
      ca125: '',
      weight: '',
      notes: '',
      measurementContext: '',
      weightLocation: '',
      custom: {},
      createdAt: '',
      editDate: '',
      editTime: ''
    }
  });

  useEffect(() => {
    if (metric && isOpen) {
      form.reset({
        bloodPressure: metric.bloodPressure || '',
        pulse: metric.pulse?.toString() || '',
        spo2: metric.spo2?.toString() || '',
        ca125: metric.ca125?.toString() || '',
        weight: metric.weight?.toString() || '',
        ...Object.fromEntries(EXTRA_KEYS.map((key) => [key, metric.values?.[key]?.toString() ?? ''])),
        // Las propias archivadas no se editan: su valor se conserva tal cual.
        custom: Object.fromEntries(
          custom.filter((m) => !m.archived).map((m) => [m.key.slice('custom:'.length), metric.values?.[m.key]?.toString() ?? '']),
        ),
        notes: metric.notes || '',
        measurementContext: metric.measurementContext || '',
        weightLocation: metric.weightLocation || '',
        createdAt: metric.createdAt || '',
        // Fecha y hora de Madrid, como se muestran en el resto de la app.
        editDate: metric.createdAt ? toAppDateTime(metric.createdAt).date : '',
        editTime: metric.createdAt ? toAppDateTime(metric.createdAt).time : '',
      });
    }
  }, [metric, isOpen, form, custom]);

  /** Quitar una medida borra su valor al guardar; si se vuelve a añadir, recupera el que tenía. */
  const toggle = (measure: ProfileMeasure) => {
    const name = (measure.startsWith('custom:') ? `custom.${measure.slice('custom:'.length)}` : measure) as 'pulse';
    const removing = selected.includes(measure);
    setSelected(removing ? selected.filter((m) => m !== measure) : [...selected, measure]);
    const also = measure === 'weight' ? [name, 'weightLocation' as const] : [name];
    for (const field of also) {
      if (removing) form.setValue(field, '', { shouldDirty: true });
      else form.resetField(field);
    }
  };

  const handleSubmit = async (data: MetricFormValues) => {
    const bad = customOutOfRange(data.custom, custom);
    if (bad) {
      form.setError(`custom.${bad.id}`, { message: bad.message });
      return;
    }
    try {
      // editDate/editTime son campos del formulario; a la API solo va createdAt.
      const { editDate, editTime, createdAt, ...rest } = data;
      const submitData = editDate
        ? { ...rest, createdAt: fromAppDateTime(editDate, editTime) }
        : rest;
      void createdAt;
      const saved = await metricApi.update(metric.id, submitData);
      toast.success(t('Toast.updateSuccess'));
      onSuccess(saved ? { kind: 'metric', saved } : undefined);
      onClose();
    } catch (e) {
      if (e instanceof ApiError && e.message === "UNAUTHORIZED") {
        toast.error(t('Toast.sessionExpired'));
      } else {
        toast.error(t('Toast.errorSaving'));
      }
    }
  };


  return (
    <Form {...form}>
      <ConfirmDialog
        asForm
        noAutoFocus
        wide
        open={isOpen}
        icon={
          form.formState.isSubmitting ? <Loader2 size={22} className="animate-spin" /> : <Pencil size={22} />
        }
        title={t('History.editTitle')}
        confirmLabel={t('History.save')}
        cancelLabel={t('History.cancel')}
        confirmDisabled={form.formState.isSubmitting}
        onConfirm={form.handleSubmit(handleSubmit)}
        onCancel={onClose}
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">

            {/* DATE (Full width top) */}
            <div className="lg:col-span-12 grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-4 md:w-2/3 lg:w-1/2">
              <FormField
                control={form.control}
                name="editDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('HealthEvents.date')}</FormLabel>
                    <FormControl>
                      <Input type="date" className="bg-background border-input text-foreground" {...field} value={field.value || ''} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="editTime"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t('HealthEvents.time')}</FormLabel>
                    <FormControl>
                      <Input type="time" className="bg-background border-input text-foreground" {...field} value={field.value || ''} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="lg:col-span-12">
              <MetricFields
                control={form.control}
                examples={false}
                selected={selected}
                onRemove={toggle}
                closedLab
                actions={<MeasurePicker available={available} selected={selected} onToggle={toggle} />}
              />
            </div>

            <div className="lg:col-span-12">
              <NoValuesError control={form.control} />
            </div>
        </div>
      </ConfirmDialog>
    </Form>
  );
}
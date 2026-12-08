'use client';

import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Save, Pencil, ArrowLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from "@/components/ui/button";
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
import { LABEL_CLASS, MetricFields, NoValuesError } from '@/components/health-entry/MetricFields';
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
        notes: metric.notes || '',
        measurementContext: metric.measurementContext || '',
        weightLocation: metric.weightLocation || '',
        createdAt: metric.createdAt || '',
        // Fecha y hora de Madrid, como se muestran en el resto de la app.
        editDate: metric.createdAt ? toAppDateTime(metric.createdAt).date : '',
        editTime: metric.createdAt ? toAppDateTime(metric.createdAt).time : '',
      });
    }
  }, [metric, isOpen, form]);

  const handleSubmit = async (data: MetricFormValues) => {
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

  if (!isOpen) return null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent onOpenAutoFocus={(e) => e.preventDefault()} className="max-w-2xl max-h-[90vh] overflow-y-auto bg-card border-border shadow-2xl [&>button]:hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-foreground">
            <Pencil size={18} /> {t('History.editTitle')}
          </DialogTitle>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(handleSubmit)} className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2">

            {/* DATE (Full width top) */}
            <div className="lg:col-span-12 grid grid-cols-2 gap-4 md:w-2/3 lg:w-1/2">
              <FormField
                control={form.control}
                name="editDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={LABEL_CLASS}>{t('HealthEvents.date')}</FormLabel>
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
                    <FormLabel className={LABEL_CLASS}>{t('HealthEvents.time')}</FormLabel>
                    <FormControl>
                      <Input type="time" className="bg-background border-input text-foreground" {...field} value={field.value || ''} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="lg:col-span-12">
              <MetricFields control={form.control} examples={false} />
            </div>

            <div className="lg:col-span-12">
              <NoValuesError control={form.control} />
              <div className="flex justify-end gap-3 pt-2">
                <Button type="button" variant="outline" onClick={onClose} className="h-auto py-4 px-6 rounded-xl font-bold text-muted-foreground border-border hover:bg-hover hover:text-accent-foreground">
                  <ArrowLeft size={18} />
                </Button>
                <Button type="submit" disabled={form.formState.isSubmitting} className="h-auto py-4 px-6 rounded-xl font-bold flex gap-2 bg-save text-save-foreground border border-border shadow-lg hover:shadow-xl hover:bg-save/90 transition-all">
                  <Save size={18} />
                </Button>
              </div>
            </div>

          </form>
        </Form>
      </DialogContent >
    </Dialog >
  );
}
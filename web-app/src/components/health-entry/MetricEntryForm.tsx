'use client';

import { useTranslations } from 'next-intl';
import { useForm, type Control } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Heart, Scale } from 'lucide-react';
import { toast } from 'sonner';
import { useMetricManager } from '@/hooks/useMetricManager';
import { metricSchema, MetricFormValues, MetricFormInput } from '@/lib/schemas';
import { metricApi, ApiError } from '@/lib/api';
import { SelectOption } from '@/lib/options';
import { enqueue } from '@/lib/offline-queue';
import { HoldToClearButton } from './HoldToClearButton';
import { SaveButton } from './SaveButton';

import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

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

const LABEL_CLASS = 'text-xs font-bold text-muted-foreground uppercase tracking-wider';
const NUMBER_INPUT_CLASS =
  'text-center font-mono bg-background border-border text-foreground placeholder:text-muted-foreground';

type MetricControl = Control<MetricFormInput, unknown, MetricFormValues>;

/** Campo de texto corto centrado (tensión, pulso, SpO2, CA125, peso). */
function ValueField({ control, name, label, placeholder, type = 'number' }: {
  control: MetricControl;
  name: 'bloodPressure' | 'pulse' | 'spo2' | 'ca125' | 'weight';
  label: string;
  placeholder: string;
  type?: 'number' | 'text';
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel className={LABEL_CLASS}>{label}</FormLabel>
          <FormControl>
            <Input type={type} placeholder={placeholder} className={NUMBER_INPUT_CLASS} {...field} value={field.value || ''} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/** Desplegable de contexto o lugar. */
function OptionField({ control, name, label, placeholder, options, renderOption }: {
  control: MetricControl;
  name: 'measurementContext' | 'weightLocation';
  label: string;
  placeholder: string;
  options: SelectOption[];
  renderOption: (option: SelectOption) => string;
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel className={LABEL_CLASS}>{label}</FormLabel>
          <Select onValueChange={field.onChange} value={field.value || ''}>
            <FormControl>
              <SelectTrigger className="bg-background border-border">
                <SelectValue placeholder={placeholder} />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {options.map(opt => (
                <SelectItem key={opt.key} value={opt.key}>{renderOption(opt)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

export function MetricEntryForm({ onSuccess }: { onSuccess: () => void }) {
  const t = useTranslations();
  const { contextOptions, locationOptions, translateOption } = useMetricManager();

  const form = useForm<MetricFormInput, unknown, MetricFormValues>({
    resolver: zodResolver(metricSchema),
    defaultValues: EMPTY_METRIC,
  });

  const onSubmit = async (data: MetricFormValues) => {
    try {
      await metricApi.create(data);
      form.reset(EMPTY_METRIC);
      toast.success(t('Toast.saveSuccess'));
      onSuccess();
    } catch (err) {
      // Sin conexión: se guarda en el dispositivo con la hora actual y se enviará al volver la red.
      if (err instanceof ApiError && err.status === 0) {
        enqueue({ kind: 'metric', data: { ...data, createdAt: new Date().toISOString() } });
        form.reset(EMPTY_METRIC);
        toast.info(t('Offline.savedLocally'));
        return;
      }
      toast.error(err instanceof ApiError && err.message === 'UNAUTHORIZED' ? t('Toast.sessionExpired') : t('Toast.errorSaving'));
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* DATOS FISIOLÓGICOS */}
        <div className="lg:col-span-8 p-5 rounded-xl border border-border bg-muted/30">
          <div className="flex items-center gap-2 mb-4 text-foreground font-bold border-b border-border pb-2">
            <Heart size={18} /> {t('Form.physiologicalData')}
          </div>

          <div className="grid grid-cols-2 lg:flex lg:flex-row gap-4 pt-2">
            <div className="col-span-2 lg:flex-1 lg:min-w-[150px]">
              <OptionField
                control={form.control}
                name="measurementContext"
                label={t('Form.contextLabel')}
                placeholder={t('Form.contextPlaceholder')}
                options={contextOptions}
                renderOption={opt => translateOption('ContextOptions', opt)}
              />
            </div>
            <div className="col-span-1 lg:w-24">
              <ValueField control={form.control} name="ca125" label={t('Form.ca125Label')} placeholder="35.5" />
            </div>
            <div className="col-span-1 lg:w-24">
              <ValueField control={form.control} name="bloodPressure" label={t('Form.bpLabel')} placeholder="120/80" type="text" />
            </div>
            <div className="col-span-1 lg:w-24">
              <ValueField control={form.control} name="pulse" label={t('Form.pulseLabel')} placeholder="80" />
            </div>
            <div className="col-span-1 lg:w-24">
              <ValueField control={form.control} name="spo2" label={t('Form.spo2Label')} placeholder="98" />
            </div>
          </div>
        </div>

        {/* CONTROL DE PESO */}
        <div className="lg:col-span-4 p-5 rounded-xl border border-border bg-muted/30 flex flex-col h-full">
          <div className="flex items-center gap-2 mb-4 text-foreground font-bold border-b border-border pb-2">
            <Scale size={18} /> {t('Form.weightControl')}
          </div>
          <div className="flex flex-row gap-4 grow">
            <div className="flex-1 min-w-[120px]">
              <OptionField
                control={form.control}
                name="weightLocation"
                label={t('Form.locationLabel')}
                placeholder={t('Form.locationPlaceholder')}
                options={locationOptions}
                renderOption={opt => translateOption('LocationOptions', opt)}
              />
            </div>
            <div className="w-24 shrink-0">
              <ValueField control={form.control} name="weight" label={t('Form.kgLabel')} placeholder="75.5" />
            </div>
          </div>
        </div>

        {/* NOTAS Y BOTONES */}
        <div className="lg:col-span-12 space-y-4">
          <FormField
            control={form.control}
            name="notes"
            render={({ field }) => (
              <FormItem>
                <FormLabel className="text-sm font-medium text-foreground">{t('Form.notes')}</FormLabel>
                <FormControl>
                  <Textarea
                    placeholder={t('Form.notesPlaceholder')}
                    className="resize-none h-20 bg-background border-border text-foreground placeholder:text-muted-foreground"
                    {...field}
                    value={field.value || ''}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="flex gap-3 justify-end">
            <HoldToClearButton title={t('Form.holdToClear')} onComplete={() => form.reset(EMPTY_METRIC)} />
            <SaveButton isSubmitting={form.formState.isSubmitting} label={t('History.save')} />
          </div>
        </div>
      </form>
    </Form>
  );
}

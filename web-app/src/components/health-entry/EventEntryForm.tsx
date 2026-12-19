'use client';

import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { eventSchema, EventFormValues } from '@/lib/schemas';
import { metricApi, ApiError } from '@/lib/api';
import { useOptions } from '@/components/options-provider';
import { fromAppDateTime, toAppDateTime } from '@/lib/app-time';
import { newClientId } from '@/lib/client-id';
import { enqueue } from '@/lib/offline-queue';
import { HoldToClearButton } from './HoldToClearButton';
import { SaveButton } from './SaveButton';
import { INPUT_PLACEHOLDER, SELECT_PLACEHOLDER } from './placeholder-style';

import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { DataChange } from '@/types/metrics';
import { useSavedFlash } from '@/hooks/useSavedFlash';

const LABEL_CLASS = 'text-xs font-bold text-muted-foreground uppercase tracking-wider';

/** Formulario vacío con la fecha y hora actuales. */
const emptyEvent = (): EventFormValues => ({
  type: '',
  ...toAppDateTime(new Date()),
  notes: '',
});

export function EventEntryForm({ onSuccess }: { onSuccess: (change?: DataChange) => void }) {
  const t = useTranslations();
  const options = useOptions();

  const form = useForm<EventFormValues>({
    resolver: zodResolver(eventSchema),
    defaultValues: emptyEvent(),
  });

  const { saved: justSaved, flash } = useSavedFlash();

  const onSubmit = async (data: EventFormValues) => {
    // Une fecha y hora (de Madrid) en un único instante
    const payload = {
      // El mismo identificador en el primer envío y en los reintentos.
      clientId: newClientId(),
      type: data.type,
      notes: data.notes,
      date: fromAppDateTime(data.date, data.time),
    };
    try {
      const saved = await metricApi.createEvent(payload);
      form.reset(emptyEvent());
      flash();
      toast.success(t('Toast.eventSaved'));
      onSuccess(saved ? { kind: 'event', saved } : undefined);
    } catch (err) {
      // Sin conexión: se guarda en el dispositivo y se enviará al volver la red.
      if (err instanceof ApiError && err.status === 0) {
        enqueue({ kind: 'event', data: payload });
        form.reset(emptyEvent());
        toast.info(t('Offline.savedLocally'));
        return;
      }
      toast.error(err instanceof ApiError && err.message === 'UNAUTHORIZED' ? t('Toast.sessionExpired') : t('Toast.eventError'));
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        <div className="grid grid-cols-1 md:flex md:flex-wrap md:items-start gap-6">
          <FormField
            control={form.control}
            name="type"
            render={({ field }) => (
              <FormItem className="md:w-72">
                <FormLabel className={LABEL_CLASS}>{t('HealthEvents.type')}</FormLabel>
                <Select onValueChange={field.onChange} value={field.value || ''}>
                  <FormControl>
                    <SelectTrigger className={`bg-background border-input ${SELECT_PLACEHOLDER}`}>
                      <SelectValue placeholder={t('HealthEvents.typePlaceholder')} />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {options.choices('event').map(o => (
                      <SelectItem key={o.key} value={o.key}>{o.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="grid grid-cols-2 gap-2 md:w-80">
            <FormField
              control={form.control}
              name="date"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className={LABEL_CLASS}>{t('HealthEvents.date')}</FormLabel>
                  <FormControl>
                    <Input type="date" className="bg-background border-input text-foreground" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="time"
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
        </div>

        <FormField
          control={form.control}
          name="notes"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-sm font-medium text-foreground">{t('HealthEvents.notes')}</FormLabel>
              <FormControl>
                <Textarea
                  placeholder={t('HealthEvents.notesPlaceholder')}
                  className={`bg-background border-input text-foreground h-32 resize-none ${INPUT_PLACEHOLDER}`}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="flex gap-3 justify-end pt-2">
          <HoldToClearButton title={t('Form.holdToClear')} durationMs={1000} onComplete={() => form.reset(emptyEvent())} />
          <SaveButton isSubmitting={form.formState.isSubmitting} saved={justSaved} label={t('HealthEvents.save')} />
        </div>
      </form>
    </Form>
  );
}

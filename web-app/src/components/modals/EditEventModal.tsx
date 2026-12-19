'use client';

import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Loader2, Pencil } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { eventSchema, EventFormValues } from '@/lib/schemas';
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SELECT_PLACEHOLDER } from "@/components/health-entry/placeholder-style";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { useOptions } from '@/components/options-provider';
import { metricApi, ApiError } from '@/lib/api';
import { HealthEvent } from '@/types/metrics';
import { fromAppDateTime, toAppDateTime } from '@/lib/app-time';
import { toast } from 'sonner';
import type { DataChange } from '@/types/metrics';

interface EditEventModalProps {
    isOpen: boolean;
    onClose: () => void;
    event: HealthEvent;
    onSuccess: (change?: DataChange) => void;
}

export function EditEventModal({ isOpen, onClose, event, onSuccess }: EditEventModalProps) {
    const t = useTranslations();
    const options = useOptions();

    const form = useForm<EventFormValues>({
        resolver: zodResolver(eventSchema),
        defaultValues: {
            type: '',
            date: toAppDateTime(new Date()).date,
            notes: ''
        }
    });

    useEffect(() => {
        if (event && isOpen) {
            // Fecha y hora de Madrid, como se muestran en el resto de la app.
            form.reset({
                type: event.type,
                ...toAppDateTime(event.date),
                notes: event.notes || ''
            });
        }
    }, [event, isOpen, form]);

    const handleSubmit = async (data: EventFormValues) => {
        try {
            // Une fecha y hora (de Madrid) en un único instante
            const date = fromAppDateTime(data.date, data.time);
            const saved = await metricApi.updateEvent(event.id, { type: data.type, notes: data.notes, date });

            toast.success(t('Toast.updateSuccess'));
            onSuccess(saved ? { kind: 'event', saved } : undefined);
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
        open={isOpen}
        icon={
          form.formState.isSubmitting ? <Loader2 size={22} className="animate-spin" /> : <Pencil size={22} />
        }
        title={t('HealthEvents.editEvent')}
        confirmLabel={t('History.save')}
        cancelLabel={t('History.cancel')}
        confirmDisabled={form.formState.isSubmitting}
        onConfirm={form.handleSubmit(handleSubmit)}
        onCancel={onClose}
      >
        <div className="space-y-4">

                        <FormField
                            control={form.control}
                            name="type"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel className="text-xs font-bold text-muted-foreground uppercase">{t('HealthEvents.label')}</FormLabel>
                                    <Select onValueChange={field.onChange} defaultValue={field.value} value={field.value}>
                                        <FormControl>
                                            <SelectTrigger className={`bg-background border-input ${SELECT_PLACEHOLDER}`}>
                                                <SelectValue placeholder={t('HealthEvents.typePlaceholder')} />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            {options.choices('event', field.value).map(o => (
                                                <SelectItem key={o.key} value={o.key}>
                                                    {o.label}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <div className="grid grid-cols-2 gap-4">
                            <FormField
                                control={form.control}
                                name="date"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-xs font-bold text-muted-foreground uppercase">{t('History.cols.date')}</FormLabel>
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
                                        <FormLabel className="text-xs font-bold text-muted-foreground uppercase">{t('HealthEvents.time')}</FormLabel>
                                        <FormControl>
                                            <Input type="time" className="bg-background border-input text-foreground" {...field} value={field.value || ''} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </div>

                        <FormField
                            control={form.control}
                            name="notes"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel className="text-xs font-bold text-muted-foreground uppercase">{t('Form.notes')}</FormLabel>
                                    <FormControl>
                                        <Textarea className="bg-background border-input h-20 resize-none" {...field} value={field.value || ''} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
        </div>
      </ConfirmDialog>
    </Form>
    );
}

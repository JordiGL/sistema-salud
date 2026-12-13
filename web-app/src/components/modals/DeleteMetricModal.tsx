'use client';

import { useState } from 'react';
import { Activity, CalendarClock, Droplets, FileText, Heart, Loader2, Scale, TestTube, Trash2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { metricApi } from '@/lib/api';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from "@/components/ui/button";
import { APP_TIME_ZONE } from '@/config/time';
import { eventColor } from '@/lib/chart-utils';
import type { HealthEvent, Metric } from '@/types/metrics';
import type { DataChange } from '@/types/metrics';

interface DeleteMetricModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** El registro o evento que se va a borrar: se muestra para poder comprobarlo. */
  record: Metric | HealthEvent;
  onSuccess: (change?: DataChange) => void;
  type?: 'metric' | 'event';
}

export function DeleteMetricModal({ isOpen, onClose, record, onSuccess, type = 'metric' }: DeleteMetricModalProps) {
  const t = useTranslations();
  const locale = useLocale();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleDelete = async () => {
    setIsSubmitting(true);
    try {
      if (type === 'event') {
        await metricApi.deleteEvent(record.id);
      } else {
        await metricApi.delete(record.id);
      }
      toast.success(t('Toast.deleteSuccess'));
      onSuccess({ kind: type, deletedId: record.id });
      onClose();
    } catch {
      toast.error(t('Toast.deleteError'));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const event = type === 'event' ? (record as HealthEvent) : null;
  const metric = type === 'event' ? null : (record as Metric);
  const date = new Date(event?.date || record.createdAt);

  const values = metric
    ? ([
        ['bp', Activity, metric.bloodPressure, 'mmHg'],
        ['pulse', Heart, metric.pulse, 'bpm'],
        ['spo2', Droplets, metric.spo2, '%'],
        ['ca125', TestTube, metric.ca125, 'U/ml'],
        ['weight', Scale, metric.weight, 'kg'],
      ] as const).filter(([, , value]) => value !== undefined && value !== null && value !== '')
    : [];

  const color = event ? eventColor(event.type) : undefined;
  const day = date.toLocaleDateString(locale, { timeZone: APP_TIME_ZONE, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const time = date.toLocaleTimeString(locale, { timeZone: APP_TIME_ZONE, hour: '2-digit', minute: '2-digit' });

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-sm gap-5 rounded-2xl bg-card sm:rounded-2xl [&>button]:hidden">
        <DialogHeader className="items-center gap-2 space-y-0 text-center sm:text-center">
          <div className="mb-1 rounded-md border border-border bg-muted/30 p-3 text-metric-alert"><Trash2 size={24} /></div>
          <DialogTitle className="text-lg font-bold text-foreground">
            {event ? t('HealthEvents.deleteTitle') : t('History.deleteTitle')}
          </DialogTitle>
          <DialogDescription>{t('History.deleteWarning')}</DialogDescription>
        </DialogHeader>

        <div className="overflow-hidden rounded-xl border border-border text-sm">
          {/* Cabecera: de cuándo es (y, en un evento, qué es). */}
          <div
            className="flex items-center gap-3 bg-muted px-4 py-3"
            style={color ? { backgroundColor: `color-mix(in srgb, ${color}, transparent 88%)` } : undefined}
          >
            <CalendarClock size={20} className="shrink-0 text-muted-foreground" style={color ? { color } : undefined} />
            <div className="min-w-0">
              {event && <p className="font-bold text-foreground">{t(`HealthEvents.types.${event.type}`)}</p>}
              <p className={`first-letter:uppercase ${event ? 'text-xs text-muted-foreground' : 'font-semibold text-foreground'}`}>{day}</p>
              <p className="text-xs text-muted-foreground">{time}</p>
            </div>
          </div>

          {values.length > 0 && (
            <dl className="flex flex-wrap gap-px border-t border-border bg-border">
              {values.map(([key, Icon, value, unit]) => (
                <div key={key} className="flex min-w-[33%] flex-1 flex-col items-center gap-1 bg-card px-2 py-3">
                  <dt className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    <Icon size={12} /> {t(`History.cols.${key}`)}
                  </dt>
                  <dd className="flex flex-col items-center whitespace-nowrap text-xl font-bold leading-tight text-foreground">
                    {value}<span className="text-[11px] font-medium text-muted-foreground">{unit}</span>
                  </dd>
                </div>
              ))}
            </dl>
          )}

          {record.notes && (
            <div className="flex items-start gap-2 border-t border-border px-4 py-3 text-muted-foreground">
              <FileText size={14} className="mt-0.5 shrink-0" />
              <p className="line-clamp-2 italic">{record.notes}</p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Button variant="outline" onClick={onClose} className="h-11 rounded-xl font-bold">
            {t('History.cancel')}
          </Button>
          <Button variant="destructive" onClick={handleDelete} disabled={isSubmitting} className="h-11 rounded-xl font-bold">
            {isSubmitting && <Loader2 className="animate-spin" />}
            {t('History.delete')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

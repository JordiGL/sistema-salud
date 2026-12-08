'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { CalendarClock, Pencil, Trash2 } from 'lucide-react';
import type { HealthEvent } from '@/types/metrics';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { DELETE_BUTTON, EDIT_BUTTON } from '@/components/ui/row-actions';
import { EditEventModal } from '@/components/modals/EditEventModal';
import { DeleteMetricModal } from '@/components/modals/DeleteMetricModal';
import { APP_TIME_ZONE } from '@/config/time';
import { eventColor } from '@/lib/chart-utils';
import type { DataChange } from '@/types/metrics';

/** Tarjeta de un evento (quimioterapia, visita…) para la vista de tarjetas del historial. */
export function EventCard({ event, onRefresh }: { event: HealthEvent; onRefresh: (change?: DataChange) => void }) {
  const t = useTranslations();
  const locale = useLocale();
  const date = new Date(event.date || event.createdAt);
  const color = eventColor(event.type);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  return (
    <>
      <Card
        className="border-l-4 shadow-sm"
        style={{ borderLeftColor: color, backgroundColor: `color-mix(in srgb, ${color}, transparent 90%)` }}
      >
        <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 pb-2">
          <div className="flex items-center gap-2">
            <CalendarClock size={18} style={{ color }} />
            <div>
              <p className="font-semibold text-foreground">{t(`HealthEvents.types.${event.type}`)}</p>
              <p className="text-xs text-muted-foreground">
                {date.toLocaleDateString(locale, { timeZone: APP_TIME_ZONE })}{' '}
                <span className="mx-1">|</span>
                {date.toLocaleTimeString(locale, { timeZone: APP_TIME_ZONE, hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="icon" aria-label={t('History.edit')} title={t('History.edit')} onClick={() => setEditing(true)} className={EDIT_BUTTON}>
              <Pencil size={14} />
            </Button>
            <Button variant="ghost" size="icon" aria-label={t('History.delete')} title={t('History.delete')} onClick={() => setDeleting(true)} className={DELETE_BUTTON}>
              <Trash2 size={14} />
            </Button>
          </div>
        </CardHeader>
        {event.notes && (
          <CardContent>
            <p className="text-sm text-muted-foreground italic">“{event.notes}”</p>
          </CardContent>
        )}
      </Card>

      {editing && <EditEventModal isOpen onClose={() => setEditing(false)} event={event} onSuccess={onRefresh} />}
      {deleting && (
        <DeleteMetricModal isOpen onClose={() => setDeleting(false)} record={event} onSuccess={onRefresh} type="event" />
      )}
    </>
  );
}

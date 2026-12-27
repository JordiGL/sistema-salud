'use client';

import { useOptions } from '@/components/options-provider';
import { CalendarClock } from 'lucide-react';
import type { HealthEvent } from '@/types/metrics';
import { EditEventModal } from '@/components/modals/EditEventModal';
import { DeleteMetricModal } from '@/components/modals/DeleteMetricModal';
import { CardActions, CardDate } from '@/components/ui/card-parts';
import { eventColor } from '@/lib/chart-utils';
import type { DataChange } from '@/types/metrics';
import { useItemMotion } from '@/lib/item-motion';
import { useModalTarget } from '@/hooks/useModalTarget';

/** Tarjeta de un evento (quimioterapia, visita…) para la vista de tarjetas del historial. */
export function EventCard({ event, onRefresh }: { event: HealthEvent; onRefresh: (change?: DataChange) => void }) {
  const options = useOptions();
  const color = eventColor(event.type);
  const editing = useModalTarget<true>();
  const deleting = useModalTarget<true>();
  const motion = useItemMotion(event.id);

  return (
    <>
      <div className={`rounded-lg border border-border bg-card shadow-sm overflow-hidden ${motion}`}>
        <div className="p-4 flex items-start justify-between gap-2">
          <div className="flex flex-col gap-1.5 min-w-0">
            <CardDate date={new Date(event.date || event.createdAt)} authorId={event.createdById} color={color} />
            {/* El texto, casi el del tema: el perfil puede elegir cualquier color y siempre se ha de leer. */}
            <span className="inline-flex w-fit items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-semibold" style={{ color: `color-mix(in srgb, ${color} 30%, var(--foreground))`, backgroundColor: `color-mix(in srgb, ${color}, transparent 88%)` }}>
              <CalendarClock size={14} aria-hidden style={{ color }} /> {options.label('event', event.type)}
            </span>
            {event.notes && <span className="text-[13px] italic text-muted-foreground">{event.notes}</span>}
          </div>
          <CardActions onEdit={() => editing.show(true)} onDelete={() => deleting.show(true)} />
        </div>
      </div>

      {editing.target && <EditEventModal isOpen={editing.isOpen} onClose={editing.close} event={event} onSuccess={onRefresh} />}
      {deleting.target && (
        <DeleteMetricModal isOpen={deleting.isOpen} onClose={deleting.close} record={event} onSuccess={onRefresh} type="event" />
      )}
    </>
  );
}

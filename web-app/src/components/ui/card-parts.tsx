'use client';

import { AlertOctagon, AlertTriangle, Pencil, Trash2 } from 'lucide-react';
import { useAbility } from '@/components/profiles/use-ability';
import { isMine, useAuthorName } from '@/components/profiles/authors-context';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { DELETE_BUTTON, EDIT_BUTTON } from '@/components/ui/row-actions';
import { APP_TIME_ZONE } from '@/config/time';
import type { HealthStatus } from '@/lib/health-criteria';

/** Color de la marca de la fecha según el estado de la medición. */
export const STATUS_STRIPE: Record<HealthStatus, string> = {
  normal: 'var(--metric-stable)',
  warning: 'var(--metric-warning)',
  danger: 'var(--metric-alert)',
};

/** "Mar, 8 dic 2026 · 08:00", con una marca vertical del color del estado o del evento. */
export function CardDate({ date, color, authorId, mark }: { date: Date; color: string; authorId?: string | null; mark?: React.ReactNode }) {
  const t = useTranslations('History');
  const author = useAuthorName(authorId);
  const locale = useLocale();
  const day = date.toLocaleDateString(locale, { timeZone: APP_TIME_ZONE, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const time = date.toLocaleTimeString(locale, { timeZone: APP_TIME_ZONE, hour: '2-digit', minute: '2-digit' });
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <span aria-hidden className="w-1 h-3.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
      <span className="first-letter:uppercase">{day} · {time}</span>
      {mark}
      {author && <span className="truncate">· {t('recordedBy', { name: isMine(authorId) ? t('you') : author })}</span>}
    </span>
  );
}

/** Etiqueta Aviso/Alerta; no se muestra si todo está en rango. */
export function StatusChip({ status }: { status: HealthStatus }) {
  const t = useTranslations();
  if (status === 'normal') return null;
  const color = STATUS_STRIPE[status];
  const Icon = status === 'danger' ? AlertOctagon : AlertTriangle;
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md" style={{ color, backgroundColor: `color-mix(in srgb, ${color}, transparent 85%)` }}>
      <Icon size={11} aria-hidden /> {t(`Status.${status}`)}
    </span>
  );
}

export function CardActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  const t = useTranslations();
  // Un lector solo ve.
  const canEdit = useAbility().can('update', 'Metric');
  if (!canEdit) return null;
  return (
    <div className="flex gap-0.5 -mr-1.5 -mt-1">
      <Button variant="ghost" size="icon" aria-label={t('History.edit')} title={t('History.edit')} onClick={onEdit} className={`${EDIT_BUTTON} text-muted-foreground`}>
        <Pencil size={15} />
      </Button>
      <Button variant="ghost" size="icon" aria-label={t('History.delete')} title={t('History.delete')} onClick={onDelete} className={DELETE_BUTTON}>
        <Trash2 size={15} />
      </Button>
    </div>
  );
}

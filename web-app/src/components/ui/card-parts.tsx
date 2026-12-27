'use client';

import { AlertOctagon, AlertTriangle, Pencil, Trash2 } from 'lucide-react';
import { useAbility } from '@/components/profiles/use-ability';
import { isMine, useAuthorName } from '@/components/profiles/authors-context';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { DELETE_BUTTON, EDIT_BUTTON } from '@/components/ui/row-actions';
import { APP_TIME_ZONE } from '@/config/time';
import type { HealthStatus } from '@/lib/health-criteria';
import { Badge } from '@/components/ui/badge';

/** Color de la marca de la fecha según el estado de la medición. */
export const STATUS_STRIPE: Record<HealthStatus, string> = {
  normal: 'var(--metric-stable)',
  warning: 'var(--metric-warning)',
  danger: 'var(--metric-alert)',
};

/** "Mar, 8 dic 2026 · 08:00", con una marca vertical del color del estado o del evento. */
export function CardDate({ date, color, authorId }: { date: Date; color: string; authorId?: string | null }) {
  const t = useTranslations('History');
  const author = useAuthorName(authorId);
  const locale = useLocale();
  const day = date.toLocaleDateString(locale, { timeZone: APP_TIME_ZONE, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const time = date.toLocaleTimeString(locale, { timeZone: APP_TIME_ZONE, hour: '2-digit', minute: '2-digit' });
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <span aria-hidden className="w-1 h-3.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
      <span className="first-letter:uppercase">{day} · {time}</span>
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
    // El texto, un poco hacia el del tema: solo con su color no se lee bien sobre su propio fondo.
    <Badge style={{ color: `color-mix(in srgb, ${color} 80%, var(--foreground))`, backgroundColor: `color-mix(in srgb, ${color}, transparent 85%)`, borderColor: `color-mix(in srgb, ${color}, transparent 70%)` }}>
      <Icon size={11} aria-hidden /> {t(`Status.${status}`)}
    </Badge>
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
      <Button variant="outline" size="icon" aria-label={t('History.delete')} title={t('History.delete')} onClick={onDelete} className={DELETE_BUTTON}>
        <Trash2 size={15} />
      </Button>
    </div>
  );
}

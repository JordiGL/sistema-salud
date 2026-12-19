'use client';

import { useLocale, useTranslations } from 'next-intl';
import { FileText, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TableCell } from '@/components/ui/table';
import { DELETE_BUTTON, EDIT_BUTTON } from '@/components/ui/row-actions';
import { APP_TIME_ZONE } from '@/config/time';
import { isMine, useAuthorName } from '@/components/profiles/authors-context';

/** Piezas comunes de las filas de la tabla del historial. */

/**
 * La fecha se queda fija a la izquierda al desplazar la tabla de lado. Lleva fondo propio,
 * para que no se transparente lo que pasa por debajo, y la raya de color de la fila (la
 * hereda de ella): la del `tr` se iría con el desplazamiento.
 */
export const STICKY_HEAD = 'sticky left-0 z-20 bg-card after:absolute after:inset-y-0 after:right-0 after:w-px after:bg-border';
const STICKY_CELL = `${STICKY_HEAD} z-10 pl-5 [border-left-color:inherit] before:absolute before:inset-y-0 before:left-0 before:border-l-4 before:[border-left-color:inherit]`;

/** Lo que ocupa varias columnas (un grupo, un evento) se queda junto a la fecha. `--date-col` la mide `StickyScrollbar`. */
export const BESIDE_DATE = 'sticky left-[calc(var(--date-col,0px)+1rem)]';

export const Empty = ({ faint = false }: { faint?: boolean }) => (
  <span className={faint ? 'text-muted-foreground/10' : 'text-muted-foreground/30'}>-</span>
);

export function DateCell({ date, timeClassName, authorId, className = '[tr:hover>&]:bg-hover' }: { date: Date; timeClassName: string; authorId?: string | null; className?: string }) {
  const locale = useLocale();
  const t = useTranslations('History');
  const author = useAuthorName(authorId);
  return (
    <TableCell
      className={`${STICKY_CELL} font-medium text-foreground ${className}`}
      title={author ? t('recordedBy', { name: isMine(authorId) ? t('you') : author }) : undefined}
    >
      <div className="flex flex-col">
        <span>{date.toLocaleDateString(locale, { timeZone: APP_TIME_ZONE })}</span>
        <span className={`text-xs font-normal ${timeClassName}`}>
          {date.toLocaleTimeString(locale, { timeZone: APP_TIME_ZONE, hour: '2-digit', minute: '2-digit' })}
        </span>
      </div>
    </TableCell>
  );
}

/** La última columna, sin título: la nota y, si se puede, editar y eliminar. A la derecha (BOTONES.md). */
export function ActionsCell({
  notes,
  showNote,
  onViewNote,
  noteClassName = '',
  onEdit,
  onDelete,
}: {
  notes?: string | null;
  /** La nota se puede ocultar en «Columnas». */
  showNote: boolean;
  onViewNote: () => void;
  noteClassName?: string;
  /** Sin ellos, solo la nota (lector, o la tabla bajo una gráfica). */
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const t = useTranslations('History');
  return (
    <TableCell className="w-px border-l border-border">
      <div className="flex justify-end gap-2">
        {showNote && notes && (
          <Button variant="outline" size="icon" aria-label={t('cols.note')} title={notes} onClick={onViewNote} className={`${EDIT_BUTTON} ${noteClassName}`}>
            <FileText size={16} />
          </Button>
        )}
        {onEdit && (
          <Button variant="outline" size="icon" aria-label={t('edit')} title={t('edit')} onClick={onEdit} className={EDIT_BUTTON}>
            <Pencil size={16} />
          </Button>
        )}
        {onDelete && (
          <Button variant="ghost" size="icon" aria-label={t('delete')} title={t('delete')} onClick={onDelete} className={DELETE_BUTTON}>
            <Trash2 size={16} />
          </Button>
        )}
      </div>
    </TableCell>
  );
}

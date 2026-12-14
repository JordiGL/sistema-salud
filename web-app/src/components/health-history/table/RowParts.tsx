'use client';

import { useLocale, useTranslations } from 'next-intl';
import { FileText, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TableCell } from '@/components/ui/table';
import { DELETE_BUTTON, EDIT_BUTTON } from '@/components/ui/row-actions';
import { APP_TIME_ZONE } from '@/config/time';
import { isMine, useAuthorName } from '@/components/profiles/authors-context';

/** Piezas comunes de las filas de la tabla del historial. */

export const Empty = ({ faint = false }: { faint?: boolean }) => (
  <span className={faint ? 'text-muted-foreground/10' : 'text-muted-foreground/30'}>-</span>
);

export function DateCell({ date, timeClassName, authorId, mark }: { date: Date; timeClassName: string; authorId?: string | null; mark?: React.ReactNode }) {
  const locale = useLocale();
  const t = useTranslations('History');
  const author = useAuthorName(authorId);
  return (
    <TableCell
      className="font-medium text-foreground"
      title={author ? t('recordedBy', { name: isMine(authorId) ? t('you') : author }) : undefined}
    >
      <div className="flex flex-col">
        <span>{date.toLocaleDateString(locale, { timeZone: APP_TIME_ZONE })}</span>
        <span className={`flex items-center gap-1 text-xs font-normal ${timeClassName}`}>
          {date.toLocaleTimeString(locale, { timeZone: APP_TIME_ZONE, hour: '2-digit', minute: '2-digit' })}
          {mark}
        </span>
      </div>
    </TableCell>
  );
}

export function NoteCell({
  notes,
  onView,
  buttonClassName,
  iconClassName,
}: {
  notes?: string | null;
  onView: () => void;
  buttonClassName: string;
  iconClassName: string;
}) {
  return (
    <TableCell className="border-l border-border">
      {notes ? (
        <Button variant="ghost" size="sm" onClick={onView} className={`h-8 w-full justify-start p-1.5 ${buttonClassName}`} title={notes}>
          <FileText size={14} className={iconClassName} />
        </Button>
      ) : (
        <Empty />
      )}
    </TableCell>
  );
}

export function ActionsCell({
  onEdit,
  onDelete,
}: {
  onEdit: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations('History');
  return (
    <TableCell className="border-l border-border text-right">
      <div className="flex justify-end gap-2">
        <Button variant="outline" size="icon" aria-label={t('edit')} title={t('edit')} onClick={onEdit} className={EDIT_BUTTON}>
          <Pencil size={16} />
        </Button>
        <Button variant="ghost" size="icon" aria-label={t('delete')} title={t('delete')} onClick={onDelete} className={DELETE_BUTTON}>
          <Trash2 size={16} />
        </Button>
      </div>
    </TableCell>
  );
}

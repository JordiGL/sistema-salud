'use client';

import { FileText } from 'lucide-react';
import { useTranslations, useLocale } from 'next-intl';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { APP_TIME_ZONE } from '@/config/time';

interface ViewNoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  note: string;
  date: Date;
}

export function ViewNoteModal({ isOpen, onClose, note, date }: ViewNoteModalProps) {
  const t = useTranslations();
  const locale = useLocale();

  return (
    <ConfirmDialog
      open={isOpen}
      icon={<FileText size={22} />}
      title={t('Form.notes')}
      cancelLabel={t('History.close')}
      onCancel={onClose}
    >
      <p className="text-xs font-medium text-muted-foreground">
        {date.toLocaleDateString(locale, { timeZone: APP_TIME_ZONE })} - {date.toLocaleTimeString(locale, { timeZone: APP_TIME_ZONE, hour: '2-digit', minute: '2-digit' })}
      </p>
      <p className="whitespace-pre-wrap break-words rounded-lg bg-muted/50 p-4 text-sm leading-relaxed text-foreground">{note}</p>
    </ConfirmDialog>
  );
}

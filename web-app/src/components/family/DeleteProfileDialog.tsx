'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Download, Loader2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { profilesApi } from '@/lib/api';
import { downloadBackup } from '@/lib/export-utils';
import type { Profile } from '@/types/profile';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

interface Summary {
  metrics: number;
  events: number;
  others: string[];
}

/**
 * Borrar un perfil con todos sus datos (solo el propietario). Dice qué se pierde, quién
 * perdería el acceso, ofrece una copia en JSON y pide escribir el nombre del perfil.
 */
export function DeleteProfileDialog({
  profile,
  onClose,
  onDeleted,
}: {
  profile: Profile | null;
  onClose: () => void;
  onDeleted: (profile: Profile) => void;
}) {
  const t = useTranslations('Family');
  const [summary, setSummary] = useState<{ id: string; data: Summary } | null>(null);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!profile) return;
    let cancelled = false;
    profilesApi
      .deletionSummary(profile.id)
      .then((data) => !cancelled && setSummary({ id: profile.id, data }))
      .catch(() => !cancelled && toast.error(t('error')));
    return () => {
      cancelled = true;
    };
  }, [profile, t]);

  const data = profile && summary?.id === profile.id ? summary.data : null;
  const matches = !!profile && typed.trim() === profile.name;

  const close = () => {
    setTyped('');
    onClose();
  };

  async function backup() {
    if (!profile) return;
    setSaving(true);
    try {
      downloadBackup(await profilesApi.exportData(profile.id), `copia_${profile.name}`);
    } catch {
      toast.error(t('error'));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!profile || !matches) return;
    setBusy(true);
    try {
      await profilesApi.delete(profile.id);
      toast.success(t('deleted'));
      setTyped('');
      onDeleted(profile);
    } catch {
      toast.error(t('error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ConfirmDialog
      open={profile !== null}
      icon={<Trash2 size={22} />}
      title={t('deleteTitle', { name: profile?.name ?? '' })}
      description={t('deleteText')}
      confirmLabel={busy ? t('deleting') : t('deleteConfirm')}
      cancelLabel={t('cancel')}
      destructive
      confirmDisabled={!matches || busy || !data}
      onConfirm={remove}
      onCancel={close}
    >
      {data ? (
        <>
          <ul className="space-y-1 rounded-lg border border-border bg-muted/40 p-3 text-sm">
            <li>{t('deleteCounts', { metrics: data.metrics, events: data.events })}</li>
            {data.others.length > 0 && <li>{t('deleteOthers', { names: data.others.join(', ') })}</li>}
          </ul>
          <Button type="button" variant="outline" size="sm" onClick={backup} disabled={saving}>
            {saving ? <Loader2 className="animate-spin" /> : <Download size={16} />} {t('deleteBackup')}
          </Button>
          <div className="space-y-1.5">
            <Label htmlFor="delete-profile-name">{t('deleteType', { name: profile?.name ?? '' })}</Label>
            <Input id="delete-profile-name" value={typed} autoComplete="off" onChange={(e) => setTyped(e.target.value)} />
          </div>
        </>
      ) : (
        <Loader2 className="animate-spin text-muted-foreground" />
      )}
    </ConfirmDialog>
  );
}

'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { profilesApi } from '@/lib/api';
import type { Profile } from '@/types/profile';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** Cambiar el nombre de un perfil (solo el propietario). */
export function RenameDialog({
  profile,
  onClose,
  onRenamed,
}: {
  profile: Profile | null;
  onClose: () => void;
  onRenamed: () => void;
}) {
  // key: el campo empieza con el nombre del perfil cada vez que se abre.
  return profile && <RenameForm key={profile.id} profile={profile} onClose={onClose} onRenamed={onRenamed} />;
}

function RenameForm({
  profile,
  onClose,
  onRenamed,
}: {
  profile: Profile;
  onClose: () => void;
  onRenamed: () => void;
}) {
  const t = useTranslations('Family');
  const [name, setName] = useState(profile.name);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      await profilesApi.rename(profile.id, name);
      onRenamed();
    } catch {
      toast.error(t('error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ConfirmDialog
      asForm
      open
      icon={busy ? <Loader2 size={22} className="animate-spin" /> : <Pencil size={22} />}
      title={t('rename')}
      description={t('renameHint')}
      confirmLabel={t('save')}
      cancelLabel={t('cancel')}
      confirmDisabled={busy || !name.trim() || name.trim() === profile.name}
      onConfirm={save}
      onCancel={onClose}
    >
      <div>
        <Label htmlFor="profile-name" className="sr-only">
          {t('name')}
        </Label>
        <Input
          id="profile-name"
          placeholder={t('name')}
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          autoFocus
        />
      </div>
    </ConfirmDialog>
  );
}

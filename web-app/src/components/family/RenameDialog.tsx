'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { profilesApi } from '@/lib/api';
import type { Profile } from '@/types/profile';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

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
  const t = useTranslations('Family');
  return (
    <Dialog open={profile !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm">
        {/* key: el campo empieza con el nombre del perfil cada vez que se abre */}
        {profile && <RenameForm key={profile.id} profile={profile} onClose={onClose} onRenamed={onRenamed} t={t} />}
      </DialogContent>
    </Dialog>
  );
}

function RenameForm({
  profile,
  onClose,
  onRenamed,
  t,
}: {
  profile: Profile;
  onClose: () => void;
  onRenamed: () => void;
  t: ReturnType<typeof useTranslations<'Family'>>;
}) {
  const [name, setName] = useState(profile.name);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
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
    <form onSubmit={save} className="space-y-4">
      <DialogHeader>
        <DialogTitle>{t('rename')}</DialogTitle>
      </DialogHeader>
      <div className="space-y-1.5">
        <Label htmlFor="profile-name">{t('name')}</Label>
        <Input id="profile-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoFocus />
      </div>
      <DialogFooter className="gap-2">
        <Button type="button" variant="outline" onClick={onClose}>
          {t('cancel')}
        </Button>
        <Button type="submit" disabled={busy || !name.trim() || name.trim() === profile.name}>
          {t('save')}
        </Button>
      </DialogFooter>
    </form>
  );
}

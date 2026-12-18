'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Loader2, LogOut, Pencil, Plus, Ruler, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError, getCurrentContext, profilesApi } from '@/lib/api';
import type { Profile } from '@/types/profile';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SettingsCard, SettingsColumn, SettingsGrid } from '@/components/settings/settings-card';
import { Label } from '@/components/ui/label';
import { IconAction } from '@/components/ui/icon-action';
import { MembersDialog } from './MembersDialog';
import { RenameDialog } from './RenameDialog';
import { MeasuresDialog } from './MeasuresDialog';
import { DeleteProfileDialog } from './DeleteProfileDialog';
import { abilityFor } from '@/components/profiles/use-ability';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useCurrentProfile } from '@/components/profiles/profile-context';
import { PROFILE_PARAM } from '@/lib/profile-choice';
import { MotionItem } from '@/components/ui/motion-item';
import { markAdded, markLeaving } from '@/lib/item-motion';

/**
 * Ajustes → Perfiles: los perfiles (personas) a los que tiene acceso la cuenta. Crear
 * perfiles, ver y gestionar quién tiene acceso (solo el propietario) y dejar un perfil.
 */
export function FamilySettings() {
  const t = useTranslations('Family');
  const [profiles, setProfiles] = useState<Profile[] | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [membersOf, setMembersOf] = useState<Profile | null>(null);
  const [renaming, setRenaming] = useState<Profile | null>(null);
  const [measuresOf, setMeasuresOf] = useState<Profile | null>(null);
  const [deleting, setDeleting] = useState<Profile | null>(null);
  const [leaving, setLeaving] = useState<Profile | null>(null);

  const load = useCallback(() => {
    profilesApi.list().then(setProfiles).catch(() => toast.error(t('error')));
  }, [t]);
  useEffect(load, [load]);
  // También la pantalla principal: el selector de perfil y los avisos de cada uno.
  const router = useRouter();
  const current = useCurrentProfile();
  const reload = () => {
    load();
    // Con el perfil abierto ya en la dirección, para que al pasar a tener varios el
    // servidor no redirija (se perdería la pantalla de Ajustes).
    const url = new URL(window.location.href);
    if (current && !url.searchParams.has(PROFILE_PARAM)) {
      url.searchParams.set(PROFILE_PARAM, current.id);
      router.replace(url.pathname + url.search, { scroll: false });
    } else {
      router.refresh();
    }
  };

  const fail = (err: unknown) => {
    const code = err instanceof ApiError ? err.message : '';
    toast.error(t(code === 'LAST_OWNER' ? 'lastOwner' : 'error'));
  };

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await profilesApi.create(name);
      if (created?.id) markAdded(created.id);
      setName('');
      toast.success(t('created'));
      reload();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  async function leave(profile: Profile) {
    setLeaving(null);
    const userId = getCurrentContext().userId;
    if (!userId) return;
    try {
      await profilesApi.removeMember(profile.id, userId);
      markLeaving(profile.id, reload);
    } catch (err) {
      fail(err);
    }
  }

  return (
    <SettingsGrid>
      <SettingsColumn>
        <SettingsCard icon={<Users size={18} />} title={t('title')} description={t('hint')}>
          {profiles === null ? (
            <Loader2 className="animate-spin text-muted-foreground" />
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border">
              {profiles.map((profile) => (
                <MotionItem key={profile.id} id={profile.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <p className="font-medium truncate">{profile.name}</p>
                    <p className="text-xs text-muted-foreground">{t(`roles.${profile.role}`)}</p>
                  </div>
                  <div className="flex gap-2">
                    <IconAction label={t('members')} onClick={() => setMembersOf(profile)}>
                      <Users />
                    </IconAction>
                    {abilityFor(profile.role).can('update', 'Measures') && (
                      <IconAction label={t('measures')} onClick={() => setMeasuresOf(profile)}>
                        <Ruler />
                      </IconAction>
                    )}
                    {abilityFor(profile.role).can('update', 'Profile') && (
                      <IconAction label={t('rename')} onClick={() => setRenaming(profile)}>
                        <Pencil />
                      </IconAction>
                    )}
                    <IconAction label={t('leave')} destructive onClick={() => setLeaving(profile)}>
                      <LogOut />
                    </IconAction>
                    {abilityFor(profile.role).can('delete', 'Profile') && (
                      <IconAction label={t('delete')} destructive onClick={() => setDeleting(profile)}>
                        <Trash2 />
                      </IconAction>
                    )}
                  </div>
                </MotionItem>
              ))}
            </ul>
          )}
        </SettingsCard>
      </SettingsColumn>
      <SettingsColumn>
        <SettingsCard icon={<Plus size={18} />} title={t('newProfile')}>
          <form onSubmit={create} className="flex flex-wrap items-end gap-3">
            <div className="space-y-1.5 flex-1 min-w-48">
              <Label htmlFor="new-profile-name" className="sr-only">{t('newProfile')}</Label>
              <Input
                id="new-profile-name"
                value={name}
                maxLength={60}
                placeholder={t('namePlaceholder')}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={busy || !name.trim()} className="ml-auto">
              {busy ? <Loader2 className="animate-spin" /> : <Plus size={16} />} {t('create')}
            </Button>
          </form>
        </SettingsCard>
      </SettingsColumn>

      <MembersDialog profile={membersOf} onClose={() => setMembersOf(null)} />
      <ConfirmDialog
        open={leaving !== null}
        icon={<LogOut size={22} />}
        title={t('leaveTitle', { name: leaving?.name ?? '' })}
        description={t('leaveConfirm')}
        confirmLabel={t('leaveAction')}
        cancelLabel={t('cancel')}
        destructive
        onConfirm={() => leaving && leave(leaving)}
        onCancel={() => setLeaving(null)}
      />
      <DeleteProfileDialog
        profile={deleting}
        onClose={() => setDeleting(null)}
        onDeleted={() => {
          const id = deleting?.id;
          setDeleting(null);
          if (id) markLeaving(id, reload);
          else reload();
        }}
      />
      <MeasuresDialog profile={measuresOf} onClose={() => setMeasuresOf(null)} />
      <RenameDialog
        profile={renaming}
        onClose={() => setRenaming(null)}
        onRenamed={() => {
          setRenaming(null);
          reload();
        }}
      />
    </SettingsGrid>
  );
}

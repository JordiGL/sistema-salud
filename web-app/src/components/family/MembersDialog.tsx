'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2, UserMinus, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError, getCurrentContext, profilesApi, type ProfileMember } from '@/lib/api';
import type { Profile, ProfileRole } from '@/types/profile';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { IconAction } from '@/components/ui/icon-action';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { abilityFor } from '@/components/profiles/use-ability';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const ROLES: ProfileRole[] = ['owner', 'editor', 'viewer'];

const selectClass =
  'h-10 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

/** Mensajes de la API → clave de traducción. */
const ERRORS: Record<string, string> = {
  ACCOUNT_NOT_FOUND: 'accountNotFound',
  ALREADY_MEMBER: 'alreadyMember',
  LAST_OWNER: 'lastOwner',
};

/**
 * Ventana «Personas con acceso a …». Todos ven la lista; solo el propietario da acceso,
 * cambia permisos o quita a alguien.
 */
export function MembersDialog({ profile, onClose }: { profile: Profile | null; onClose: () => void }) {
  const t = useTranslations('Family');
  const [members, setMembers] = useState<ProfileMember[] | null>(null);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<ProfileRole>('viewer');
  const [busy, setBusy] = useState(false);
  // Gestionar accesos (dar, cambiar y quitar): solo quien puede según las reglas.
  const isOwner = !!profile && abilityFor(profile.role).can('update', 'Member');
  const myId = getCurrentContext().userId;

  const fail = useCallback(
    (err: unknown) => {
      const code = err instanceof ApiError ? ERRORS[err.message] : undefined;
      toast.error(t(code ?? 'error'));
    },
    [t],
  );

  useEffect(() => {
    if (!profile) return;
    let current = true;
    profilesApi
      .members(profile.id)
      .then((list) => current && setMembers(list))
      .catch(fail);
    return () => {
      current = false;
      setMembers(null);
    };
  }, [profile, fail]);

  async function run(action: () => Promise<ProfileMember[] | null>) {
    if (!profile) return;
    setBusy(true);
    try {
      setMembers((await action()) ?? (await profilesApi.members(profile.id)));
      return true;
    } catch (err) {
      fail(err);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (profile && (await run(() => profilesApi.addMember(profile.id, email, role)))) setEmail('');
  }

  const [removing, setRemoving] = useState<ProfileMember | null>(null);
  const remove = (member: ProfileMember) => {
    setRemoving(null);
    if (!profile) return;
    run(() => profilesApi.removeMember(profile.id, member.userId));
  };

  return (
    <Dialog open={profile !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent aria-describedby={undefined} className="max-w-lg p-0 gap-0 flex max-h-[calc(100dvh-2rem)] flex-col overflow-hidden">
        {profile && (
          <>
            <DialogHeader className="p-4 border-b border-border text-left">
              <DialogTitle>{t('membersOf', { name: profile.name })}</DialogTitle>
            </DialogHeader>
            <div className="min-h-0 overflow-y-auto overscroll-contain">

              {members === null ? (
                <Loader2 className="m-4 animate-spin text-muted-foreground" />
              ) : (
                <ul className="divide-y divide-border">
                  {members.map((member) => {
                    const isMe = member.userId === myId;
                    return (
                      <li key={member.userId} className="flex items-center gap-3 px-4 py-3">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">
                            {member.name ?? member.email ?? ''}
                            {isMe && <span className="ml-2 text-xs text-muted-foreground">({t('you')})</span>}
                          </p>
                          {member.name && member.email && <p className="text-xs text-muted-foreground truncate">{member.email}</p>}
                        </div>
                        {isOwner ? (
                          <>
                            <select
                              aria-label={t('roleOf', { name: member.name ?? member.email ?? '' })}
                              className={selectClass}
                              value={member.role}
                              disabled={busy}
                              onChange={(e) =>
                                run(() => profilesApi.changeRole(profile.id, member.userId, e.target.value as ProfileRole))
                              }
                            >
                              {ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {t(`roles.${r}`)}
                                </option>
                              ))}
                            </select>
                            {!isMe && (
                              <IconAction label={t('remove')} destructive onClick={() => setRemoving(member)}>
                                <UserMinus />
                              </IconAction>
                            )}
                          </>
                        ) : (
                          <span className="text-xs text-muted-foreground">{t(`roles.${member.role}`)}</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}

              {isOwner && (
                <form onSubmit={add} className="p-4 border-t border-border space-y-2">
                  <Label htmlFor="member-email">{t('addPerson')}</Label>
                  <div className="flex flex-wrap gap-2">
                    <Input
                      id="member-email"
                      type="email"
                      className="flex-1 min-w-48"
                      placeholder={t('emailPlaceholder')}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                    <select
                      aria-label={t('role')}
                      className={selectClass}
                      value={role}
                      onChange={(e) => setRole(e.target.value as ProfileRole)}
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {t(`roles.${r}`)}
                        </option>
                      ))}
                    </select>
                    <Button type="submit" disabled={busy || !email}>
                      <UserPlus size={16} /> {t('add')}
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">{t('addHint')}</p>
                </form>
              )}

              <DialogFooter className="p-4">
                <Button type="button" onClick={onClose}>
                  {t('done')}
                </Button>
              </DialogFooter>
            </div>
          </>
        )}
      </DialogContent>
      <ConfirmDialog
        open={removing !== null}
        icon={<UserMinus size={22} />}
        title={t('removeTitle', { name: removing ? (removing.name ?? removing.email ?? '') : '' })}
        description={t('removeConfirm')}
        confirmLabel={t('removeAction')}
        cancelLabel={t('cancel')}
        destructive
        onConfirm={() => removing && remove(removing)}
        onCancel={() => setRemoving(null)}
      />
    </Dialog>
  );
}

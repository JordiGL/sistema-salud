'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Fingerprint, Loader2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError, passkeysApi, type Passkey } from '@/lib/api';
import { APP_TIME_ZONE } from '@/config/time';
import {
  SYNCED_PASSKEY,
  announceRemoved,
  deviceName,
  getDevicePasskey,
  hasPlatformSensor,
  isPasskeyCancelled,
  setDevicePasskey,
} from '@/lib/passkeys';
import { DEFAULT_LOCK, LOCK_SETTINGS, getLockSetting, markUnlocked, setLockSetting, type LockSetting } from '@/lib/app-lock';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { IconAction } from '@/components/ui/icon-action';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { MotionItem } from '@/components/ui/motion-item';
import { markAdded, markLeaving } from '@/lib/item-motion';

/**
 * Ajustes → Cuenta: activar la huella en este dispositivo (opcional) y quitar los
 * dispositivos que la tienen. Sin sensor y sin dispositivos, la sección no sale.
 */
export function PasskeySettings({ userId }: { userId: string }) {
  const t = useTranslations('Passkeys');
  const locale = useLocale();
  const [passkeys, setPasskeys] = useState<Passkey[] | null>(null);
  const [sensor, setSensor] = useState(false);
  const [asking, setAsking] = useState(false);
  const [shake, setShake] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<Passkey | null>(null);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [lock, setLock] = useState<LockSetting>(DEFAULT_LOCK);

  useEffect(() => {
    hasPlatformSensor().then(setSensor);
    passkeysApi
      .list()
      .then((list) => {
        setDeviceId(getDevicePasskey(userId));
        setLock(getLockSetting());
        setPasskeys(list);
      })
      .catch(() => setPasskeys(null));
  }, [userId]);

  if (!passkeys || (!sensor && passkeys.length === 0)) return null;

  const active = passkeys.some((p) => p.id === deviceId) || (deviceId === SYNCED_PASSKEY && passkeys.length > 0);
  const date = (value: string) =>
    new Date(value).toLocaleDateString(locale, { timeZone: APP_TIME_ZONE, dateStyle: 'short' });

  const closeActivation = () => {
    setAsking(false);
    setPassword('');
  };

  const activate = async () => {
    setBusy(true);
    try {
      const { id, passkeys: list } = await passkeysApi.register(password, deviceName(navigator.userAgent));
      // Acaba de poner la huella: el bloqueo no salta hasta la próxima vez.
      markUnlocked();
      setDevicePasskey(userId, id);
      setDeviceId(id);
      markAdded(id);
      setPasskeys(list);
      closeActivation();
      toast.success(t('activated'));
    } catch (err) {
      if (isPasskeyCancelled(err)) return;
      // Ya la tiene: se apunta, para ofrecerla al entrar.
      if ((err as Error).name === 'InvalidStateError') {
        setDevicePasskey(userId, SYNCED_PASSKEY);
        setDeviceId(SYNCED_PASSKEY);
        closeActivation();
      }
      if (err instanceof ApiError && err.message === 'WRONG_PASSWORD') setShake(true);
      const code = err instanceof ApiError ? (err.status === 429 ? 'TOO_MANY' : err.message) : (err as Error).name;
      const key =
        code === 'WRONG_PASSWORD'
          ? 'wrongPassword'
          : code === 'TOO_MANY'
            ? 'tooMany'
            : code === 'InvalidStateError'
              ? 'already'
              : code === 'PASSKEYS_NOT_CONFIGURED'
                ? 'notConfigured'
                : 'error';
      toast.error(t(key));
    } finally {
      setBusy(false);
    }
  };

  const changeLock = (value: LockSetting) => {
    markUnlocked();
    setLockSetting(value);
    setLock(value);
  };

  const remove = async () => {
    const passkey = removing;
    setRemoving(null);
    if (!passkey) return;
    try {
      await passkeysApi.remove(passkey.id);
      announceRemoved(passkey.id);
      if (passkey.id === deviceId) {
        setDevicePasskey(userId, null);
        setDeviceId(null);
      }
      markLeaving(passkey.id, () => setPasskeys((list) => list?.filter((p) => p.id !== passkey.id) ?? null));
      toast.success(t('removed'));
    } catch {
      toast.error(t('error'));
    }
  };

  return (
    <div className="p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-semibold">{t('title')}</h3>
          <p className="text-sm text-muted-foreground">{t(active ? 'activeHere' : 'hint')}</p>
        </div>
        {sensor && !active && (
          <Button type="button" variant="outline" onClick={() => setAsking(true)}>
            <Fingerprint size={16} /> {t('activate')}
          </Button>
        )}
      </div>

      {sensor && active && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p id="lock-label" className="text-sm font-medium">
                {t('lock')}
              </p>
              <p id="lock-hint" className="text-xs text-muted-foreground">
                {t('lockHint')}
              </p>
            </div>
            <Switch
              checked={lock !== 'off'}
              onCheckedChange={(on) => changeLock(on ? DEFAULT_LOCK : 'off')}
              aria-labelledby="lock-label"
              aria-describedby="lock-hint"
            />
          </div>
          {lock !== 'off' && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="lock-after">{t('lockAfter')}</Label>
              <Select value={lock} onValueChange={(value) => changeLock(value as LockSetting)}>
                <SelectTrigger id="lock-after" className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LOCK_SETTINGS.filter((value) => value !== 'off').map((value) => (
                    <SelectItem key={value} value={value}>
                      {t('lockMinutes', { minutes: Number(value) })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
      )}

      {passkeys.length > 0 && (
        <ul aria-label={t('devices')} className="divide-y divide-border rounded-xl border border-border">
          {passkeys.map((passkey) => (
            <MotionItem key={passkey.id} id={passkey.id} className="flex items-center justify-between gap-3 p-3">
              <div className="min-w-0">
                <p className="font-medium truncate">
                  {passkey.deviceName}
                  {passkey.id === deviceId && (
                    <span className="ml-2 text-xs text-muted-foreground">({t('thisDevice')})</span>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t('added', { date: date(passkey.createdAt) })}
                  {' · '}
                  {passkey.lastUsedAt ? t('lastUsed', { date: date(passkey.lastUsedAt) }) : t('neverUsed')}
                </p>
              </div>
              <IconAction label={t('remove', { device: passkey.deviceName })} destructive onClick={() => setRemoving(passkey)}>
                <Trash2 />
              </IconAction>
            </MotionItem>
          ))}
        </ul>
      )}

      <ConfirmDialog
        asForm
        open={asking}
        icon={busy ? <Loader2 size={22} className="animate-spin" /> : <Fingerprint size={22} />}
        title={t('activate')}
        description={t('confirmText')}
        confirmLabel={t('continue')}
        cancelLabel={t('cancel')}
        confirmDisabled={busy || !password}
        onConfirm={activate}
        onCancel={closeActivation}
      >
        <div className={`space-y-1.5 ${shake ? 'shake' : ''}`} onAnimationEnd={() => setShake(false)}>
          <Label htmlFor="passkey-password" className="sr-only">
            {t('password')}
          </Label>
          <Input
            id="passkey-password"
            placeholder={t('password')}
            type="password"
            autoComplete="current-password"
            autoFocus
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={removing !== null}
        icon={<Trash2 size={22} />}
        destructive
        title={removing ? t('removeTitle', { device: removing.deviceName }) : ''}
        description={t('removeText')}
        confirmLabel={t('removeConfirm')}
        cancelLabel={t('cancel')}
        onConfirm={remove}
        onCancel={() => setRemoving(null)}
      />
    </div>
  );
}

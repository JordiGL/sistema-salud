'use client';

import { PasswordInput } from '@/components/ui/password-input';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError, authApi } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

const MIN_LENGTH = 8;

/** Mensajes de la API → clave de traducción. */
const API_ERRORS: Record<string, string> = {
  WRONG_PASSWORD: 'wrong',
  PASSWORD_TOO_SHORT: 'tooShort',
  PASSWORD_UNCHANGED: 'unchanged',
};

/** Cambiar la contraseña sabiendo la actual (o la temporal). Cierra las demás sesiones. */
/** temporary: la actual es la contraseña temporal que le han dado. */
export function ChangePasswordForm({ onDone, temporary = false }: { onDone?: () => void; temporary?: boolean }) {
  const t = useTranslations('Account');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (next.length < MIN_LENGTH) return setError(t('tooShort'));
    if (next !== repeat) return setError(t('mismatch'));
    setError(null);
    setSaving(true);
    try {
      await authApi.changePassword(current, next);
      setCurrent('');
      setNext('');
      setRepeat('');
      toast.success(t('changed'));
      onDone?.();
    } catch (err) {
      const key = err instanceof ApiError ? (err.status === 429 ? 'tooMany' : API_ERRORS[err.message]) : undefined;
      setError(t(key ?? 'error'));
    } finally {
      setSaving(false);
    }
  }

  const field = (id: string, label: string, value: string, set: (v: string) => void, autoComplete: string) => (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <PasswordInput id={id} autoComplete={autoComplete} value={value} onChange={(e) => set(e.target.value)} required />
    </div>
  );

  return (
    <form onSubmit={submit} className="space-y-4 max-w-sm">
      {field('current-password', t(temporary ? 'temporaryPassword' : 'currentPassword'), current, setCurrent, 'current-password')}
      {field('new-password', t('newPassword'), next, setNext, 'new-password')}
      {field('repeat-password', t('repeatPassword'), repeat, setRepeat, 'new-password')}
      <p className="text-xs text-muted-foreground">{t('rules', { min: MIN_LENGTH })}</p>
      {error && (
        <p role="alert" className="text-sm text-metric-alert">
          {error}
        </p>
      )}
      <Button type="submit" disabled={saving || !current || !next || !repeat}>
        {saving && <Loader2 className="animate-spin" />} {t('save')}
      </Button>
    </form>
  );
}

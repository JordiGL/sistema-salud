import { redirect } from 'next/navigation';
import { getSessionToken } from '@/lib/session';
import { fetchWithSession } from '@/lib/server-api';
import type { Me } from '@/lib/api';
import { PasswordChangePage } from '@/components/account/PasswordChangePage';

/**
 * Cambiar la contraseña: desde Ajustes → Cuenta, o obligatorio al entrar con una
 * contraseña temporal (la API no deja hacer nada más hasta cambiarla).
 */
export default async function ChangePasswordPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!(await getSessionToken())) redirect(`/${locale}/login`);
  const me = await fetchWithSession<Me>('/me', locale);
  return <PasswordChangePage required={me.mustChangePassword} />;
}

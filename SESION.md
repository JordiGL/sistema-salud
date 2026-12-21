# Entrar y salir

Cómo se inicia y se cierra la sesión en una web con cuentas, y su código. Sigue la estructura y las capas de [PLANTILLA.md](PLANTILLA.md).

Está escrito para una web **solo con Next.js**. Si además hay una API aparte, el punto 9 dice qué cambia.

**Índice:** 1 Idea · 2 Reglas · 3 Recorridos · 4 Piezas · 5 Código: servidor · 6 Código: rutas · 7 Código: navegador · 8 Contraseñas temporales · 9 Con API aparte · 10 Qué no incluye · 11 Tests · 12 Antes de darlo por hecho

---

## 1. Idea

Al entrar, el servidor firma un **token** con el número de la cuenta y lo guarda en una **cookie que ningún script puede leer**. En cada petición comprueba dos cosas:

1. La firma y la caducidad. No necesita la base de datos.
2. La **versión de sesión** de la cuenta, en la base de datos. Cada cuenta tiene un número; el token lleva el que había al entrar. Si ya no coinciden, la sesión no vale.

Subir ese número cierra todas las sesiones de la cuenta a la vez. Es lo que hacen «Cerrar sesión» y el cambio de contraseña.

## 2. Reglas

| Regla | Por qué |
|---|---|
| El token, solo en una cookie `httpOnly`, `secure` y `sameSite=lax` | Un script malicioso no se lo puede llevar. Nunca en `localStorage` ni en una respuesta |
| **Cada página y cada ruta comprueba la sesión** | `proxy.ts` y el menú son comodidad: no protegen |
| El mismo error si falla el correo o la contraseña | No se dice quién tiene cuenta |
| Con un correo que no existe se tarda lo mismo | La duración tampoco lo delata |
| Intentos limitados, por IP **y** por correo | Lo segundo frena a quien prueba desde muchas IP |
| Los intentos se cuentan en la base de datos | En Vercel hay varias copias del servidor y cada una tendría su cuenta |
| Lo que cambia algo solo se acepta desde la propia web | Se compara la cabecera `Origin` |
| Un fallo de la base de datos es un error, no una sesión caducada | Si no, una caída echaría a todo el mundo |
| Salir borra también lo guardado en el dispositivo | Que no quede nada para quien venga detrás |
| Ni contraseñas ni tokens en los logs | |

**Cuánto dura.** 7 días sin usarla: mientras se usa, se renueva sola. Con datos delicados, 1 día. Se cambia en una línea (`SESSION_SECONDS`).

## 3. Recorridos

**Entrar**

```
formulario → POST /api/auth/login → ¿demasiados intentos? → ¿contraseña? → cookie → página principal
```

**Abrir una pantalla**

```
proxy.ts            sin token válido → /es/login
                    pasada la mitad de su duración → lo renueva
la página           requireUser() → versión anulada → /api/auth/expired → borra la cookie → /es/login
```

**Salir**

```
botón → POST /api/auth/logout → sube la versión → borra la cookie → limpia el dispositivo → /es/login
```

**La sesión se cierra desde otro sitio**

```
una petición responde 401 → aviso `auth:logout` → se limpia el dispositivo → /es/login
```

`/api/auth/expired` existe porque **una página no puede borrar cookies**. Sin ese paso, la cookie anulada se quedaría: el login enviaría a la página principal, y esta otra vez al login, sin fin.

| Salir | Qué cierra | Cuándo |
|---|---|---|
| Normal | **Todos los dispositivos** | El botón del menú |
| `scope: 'device'` | Solo este | Si la web lo ofrece aparte, o en una pantalla de bloqueo |

## 4. Piezas

| Archivo | Hace |
|---|---|
| `lib/session-token.ts` | Firma y lee el token. Datos de la cookie |
| `proxy.ts` | Redirige y renueva |
| `server/auth/auth.repository.ts` | Cuentas e intentos, en la base de datos |
| `server/auth/passwords.ts` | Cifra, compara y genera contraseñas |
| `server/auth/auth.service.ts` | Las reglas: entrar, salir, cambiar la contraseña |
| `server/auth/session.ts` | `requireUser` para páginas y `withUser` para rutas |
| `app/api/auth/*` | `login`, `logout`, `expired` y `password` |
| `lib/auth-client.ts` | Las llamadas desde el navegador |
| `components/auth/*` | Formulario, botón de salir y vigilante de la sesión |

**Instalar:** `npm i jose bcrypt server-only` y `npm i -D @types/bcrypt`.

**Clave**, en `.env` y en Vercel, distinta en cada web y en cada entorno:

```bash
# openssl rand -base64 48
SESSION_SECRET=
```

Cambiarla cierra la sesión a todo el mundo. Es lo que hay que hacer si se filtra.

---

## 5. Código: servidor

### Tablas

**`prisma/schema.prisma`**

```prisma
model User {
  id                    String    @id @default(uuid())
  /// Siempre en minúsculas.
  email                 String    @unique
  password              String
  /// Al subir, se anulan las sesiones abiertas.
  sessionVersion        Int       @default(0)
  disabledAt            DateTime?
  lastLoginAt           DateTime?
  /// Contraseña temporal: hay que cambiarla al entrar, y caduca.
  mustChangePassword    Boolean   @default(false)
  tempPasswordExpiresAt DateTime?

  @@map("users")
}

model LoginAttempt {
  id        String   @id @default(uuid())
  /// `ip:…`, `email:…` o `password:…`. El correo, cifrado: la tabla no dice quién tiene cuenta.
  key       String
  createdAt DateTime @default(now())

  @@index([key, createdAt])
  @@map("login_attempts")
}
```

En Supabase, Row Level Security activada en las dos.

### El token

**`src/lib/session-token.ts`**

```ts
import { SignJWT, jwtVerify } from 'jose';

export const SESSION_COOKIE = 'session';

/** Lo que dura sin usarla. Con datos delicados, un día. */
export const SESSION_SECONDS = 7 * 24 * 60 * 60;

export interface Session {
  userId: string;
  /** Versión de sesión de la cuenta al firmarlo. */
  version: number;
  issuedAt: number;
  expiresAt: number;
}

function secret() {
  const value = process.env.SESSION_SECRET;
  // Mejor no arrancar que firmar con una clave vacía.
  if (!value || value.length < 32) throw new Error('Falta SESSION_SECRET, o tiene menos de 32 caracteres');
  return new TextEncoder().encode(value);
}

export function createToken({ userId, version }: Pick<Session, 'userId' | 'version'>, now = Date.now()) {
  const issuedAt = Math.floor(now / 1000);
  return new SignJWT({ ver: version })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + SESSION_SECONDS)
    .sign(secret());
}

/** La sesión del token, o null si no lo hemos firmado nosotros o ha caducado. */
export async function readToken(token: string | undefined): Promise<Session | null> {
  if (!token) return null;
  const key = secret();
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ['HS256'] });
    const { sub, ver, iat, exp } = payload;
    if (!sub || typeof ver !== 'number' || !iat || !exp) return null;
    return { userId: sub, version: ver, issuedAt: iat, expiresAt: exp };
  } catch {
    return null;
  }
}

/** Pasada la mitad de su duración se cambia por otro, para que no caduque mientras se usa. */
export const shouldRenew = ({ issuedAt, expiresAt }: Session, now = Date.now()) =>
  now / 1000 >= issuedAt + (expiresAt - issuedAt) / 2;

export const cookieOptions = (maxAge: number = SESSION_SECONDS) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge,
});
```

### Redirigir y renovar

**`src/proxy.ts`**

```ts
import { NextResponse, type NextRequest } from 'next/server';
import createMiddleware from 'next-intl/middleware';
import { APP } from './config/app';
import { SESSION_COOKIE, cookieOptions, createToken, readToken, shouldRenew } from './lib/session-token';

const intl = createMiddleware({ locales: APP.locales, defaultLocale: APP.defaultLocale });

/** Lo que se ve sin cuenta, sin el idioma. Todo lo demás pide sesión. */
const PUBLIC = ['/login'];

/**
 * Lleva al login a quien no ha entrado, y renueva la sesión de quien está dentro. Es una
 * comodidad: no mira la base de datos. Quien protege es `requireUser`, en cada página.
 */
export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const locale = APP.locales.find((code) => pathname === `/${code}` || pathname.startsWith(`/${code}/`));
  // Sin idioma en la dirección, next-intl lo añade y se vuelve a pasar por aquí.
  if (!locale) return intl(request);

  const path = pathname.slice(locale.length + 1).replace(/\/$/, '') || '/';
  const session = await readToken(request.cookies.get(SESSION_COOKIE)?.value);

  if (!session && !PUBLIC.includes(path)) {
    return NextResponse.redirect(new URL(`/${locale}/login`, request.url));
  }
  if (session && path === '/login') {
    return NextResponse.redirect(new URL(`/${locale}`, request.url));
  }

  const response = intl(request);
  // Conserva la versión: si la sesión se había anulado, el token nuevo tampoco vale.
  if (session && shouldRenew(session)) {
    response.cookies.set(SESSION_COOKIE, await createToken(session), cookieOptions());
  }
  return response;
}

export const config = {
  // Ni la API, ni lo interno de Next.js, ni los archivos.
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)'],
};
```

### Base de datos

**`src/server/auth/auth.repository.ts`**

```ts
import 'server-only';
import { db } from '../db';

/** Sin la contraseña: es lo que se pasea por la aplicación. */
const ACCOUNT = { id: true, email: true, sessionVersion: true, disabledAt: true, mustChangePassword: true } as const;

export const authRepository = {
  findAccount: (id: string) => db.user.findUnique({ where: { id }, select: ACCOUNT }),

  findWithPassword: (by: { id: string } | { email: string }) => db.user.findUnique({ where: by }),

  recordLogin: (id: string, now: Date) => db.user.update({ where: { id }, data: { lastLoginAt: now } }),

  /** Anula todas las sesiones de la cuenta. */
  revokeSessions: (id: string) => db.user.update({ where: { id }, data: { sessionVersion: { increment: 1 } } }),

  /** Guarda la contraseña y anula las sesiones, todo a la vez. */
  setPassword: (id: string, password: string, temporaryUntil: Date | null = null) =>
    db.user.update({
      where: { id },
      data: {
        password,
        mustChangePassword: temporaryUntil !== null,
        tempPasswordExpiresAt: temporaryUntil,
        sessionVersion: { increment: 1 },
      },
      select: ACCOUNT,
    }),

  countAttempts: (key: string, since: Date) => db.loginAttempt.count({ where: { key, createdAt: { gte: since } } }),

  /** Apunta un intento y borra los que ya no cuentan. */
  async recordAttempt(key: string, now: Date, since: Date) {
    await db.loginAttempt.create({ data: { key, createdAt: now } });
    await db.loginAttempt.deleteMany({ where: { createdAt: { lt: since } } });
  },
};
```

### Contraseñas

**`src/server/auth/passwords.ts`**

```ts
import 'server-only';
import { randomInt, randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';

const COST = 12;
export const MIN_PASSWORD_LENGTH = 8;
/** bcrypt no mira más allá: una más larga se cortaría sin avisar. */
export const MAX_PASSWORD_BYTES = 72;
export const TEMP_PASSWORD_DAYS = 7;

// No es de nadie. Con un correo que no existe se compara contra esta, para tardar lo mismo.
const NOBODY = bcrypt.hashSync(randomUUID(), COST);

export const hashPassword = (password: string) => bcrypt.hash(password, COST);

/** Sin cuenta también compara: así la respuesta no delata si el correo existe. */
export async function passwordMatches(password: string, hash: string | undefined) {
  const matches = await bcrypt.compare(password, hash ?? NOBODY);
  return hash !== undefined && matches;
}

// Sin los que se confunden al copiarla a mano: 0 y o, 1, l e i.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

/** En grupos de cuatro, para dictarla mejor: `k7mx-2qra-9pfd`. */
export function temporaryPassword() {
  const group = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  return [group(), group(), group()].join('-');
}
```

### Las reglas

**`src/server/auth/auth.service.ts`**

```ts
import 'server-only';
import { createHash } from 'node:crypto';
import { createToken } from '@/lib/session-token';
import { authRepository } from './auth.repository';
import { MAX_PASSWORD_BYTES, MIN_PASSWORD_LENGTH, hashPassword, passwordMatches } from './passwords';

const WINDOW_MS = 60_000;
// En las pruebas de navegador se entra muchas veces seguidas: allí se sube.
const IP_LIMIT = Number(process.env.LOGIN_RATE_LIMIT) || 10;
const EMAIL_LIMIT = Number(process.env.LOGIN_RATE_LIMIT) || 5;

/** Los errores son códigos: el texto lo pone la pantalla, en su idioma. */
export type AuthError =
  | 'WRONG_CREDENTIALS'
  | 'TEMP_PASSWORD_EXPIRED'
  | 'TOO_MANY_ATTEMPTS'
  | 'WRONG_PASSWORD'
  | 'PASSWORD_TOO_SHORT'
  | 'PASSWORD_TOO_LONG'
  | 'PASSWORD_UNCHANGED';

type Result = { token: string; error?: undefined } | { token?: undefined; error: AuthError };

/** Cuenta un intento. false si ya se han gastado los de este minuto. */
async function attempt(key: string, limit: number, now: Date) {
  const since = new Date(now.getTime() - WINDOW_MS);
  if ((await authRepository.countAttempts(key, since)) >= limit) return false;
  await authRepository.recordAttempt(key, now, since);
  return true;
}

export const authService = {
  async signIn(input: { email: string; password: string; ip: string }, now = new Date()): Promise<Result> {
    const email = input.email.trim().toLowerCase();
    const emailHash = createHash('sha256').update(email).digest('hex');
    if (!(await attempt(`ip:${input.ip}`, IP_LIMIT, now)) || !(await attempt(`email:${emailHash}`, EMAIL_LIMIT, now))) {
      return { error: 'TOO_MANY_ATTEMPTS' };
    }

    const user = await authRepository.findWithPassword({ email });
    const matches = await passwordMatches(input.password, user?.password);
    if (!user || !matches || user.disabledAt) return { error: 'WRONG_CREDENTIALS' };
    // Que ha caducado solo se le dice a quien sabe la contraseña.
    if (user.mustChangePassword && user.tempPasswordExpiresAt && user.tempPasswordExpiresAt < now) {
      return { error: 'TEMP_PASSWORD_EXPIRED' };
    }

    await authRepository.recordLogin(user.id, now);
    return { token: await createToken({ userId: user.id, version: user.sessionVersion }) };
  },

  /** La cuenta de una sesión, o null si se ha anulado o la cuenta está desactivada. */
  async getSessionUser({ userId, version }: { userId: string; version: number }) {
    const user = await authRepository.findAccount(userId);
    return user && !user.disabledAt && user.sessionVersion === version ? user : null;
  },

  /** Cierra la sesión en todos los dispositivos. */
  async signOut(userId: string) {
    await authRepository.revokeSessions(userId);
  },

  /** Cierra las demás sesiones y devuelve un token nuevo para seguir en esta. */
  async changePassword(userId: string, current: string, next: string, now = new Date()): Promise<Result> {
    // Con una sesión abierta ajena tampoco se puede ir probando la contraseña.
    if (!(await attempt(`password:${userId}`, EMAIL_LIMIT, now))) return { error: 'TOO_MANY_ATTEMPTS' };
    const user = await authRepository.findWithPassword({ id: userId });
    if (!(await passwordMatches(current, user?.password))) return { error: 'WRONG_PASSWORD' };
    if (next.length < MIN_PASSWORD_LENGTH) return { error: 'PASSWORD_TOO_SHORT' };
    if (Buffer.byteLength(next) > MAX_PASSWORD_BYTES) return { error: 'PASSWORD_TOO_LONG' };
    if (next === current) return { error: 'PASSWORD_UNCHANGED' };

    const updated = await authRepository.setPassword(userId, await hashPassword(next));
    return { token: await createToken({ userId, version: updated.sessionVersion }) };
  },
};
```

### Pedir la sesión

**`src/server/auth/session.ts`**

```ts
import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, cookieOptions, readToken } from '@/lib/session-token';
import { authService } from './auth.service';

export type SessionUser = NonNullable<Awaited<ReturnType<typeof authService.getSessionUser>>>;

/** La cuenta que ha entrado, o null. `cache`: una sola consulta aunque se pida varias veces. */
export const getUser = cache(async (): Promise<SessionUser | null> => {
  const session = await readToken((await cookies()).get(SESSION_COOKIE)?.value);
  return session ? authService.getSessionUser(session) : null;
});

/** En **cada página** privada, lo primero. El marco no basta: no se repinta al navegar. */
export async function requireUser(locale: string, { allowPendingPassword = false } = {}): Promise<SessionUser> {
  const user = await getUser();
  // Una página no puede borrar la cookie anulada: lo hace esa ruta, y va al login.
  if (!user) redirect(`/api/auth/expired?locale=${locale}`);
  if (user.mustChangePassword && !allowPendingPassword) redirect(`/${locale}/cambiar-contrasena`);
  return user;
}

export const jsonError = (message: string, status: number) => NextResponse.json({ message }, { status });

/** false si la petición viene de otra web. */
export function isSameOrigin(request: NextRequest) {
  const origin = request.headers.get('origin');
  if (!origin) return true; // No es un navegador: estos siempre la envían al cambiar algo.
  try {
    return new URL(origin).host === request.headers.get('host');
  } catch {
    return false;
  }
}

/** Envuelve **cada ruta** privada: `export const POST = withUser(async (request, user) => …)`. */
export function withUser<Context = unknown>(
  handler: (request: NextRequest, user: SessionUser, context: Context) => Promise<Response>,
  { allowPendingPassword = false } = {},
) {
  return async (request: NextRequest, context: Context): Promise<Response> => {
    if (request.method !== 'GET' && !isSameOrigin(request)) return jsonError('FORBIDDEN_ORIGIN', 403);
    const user = await getUser();
    if (!user) return jsonError('UNAUTHORIZED', 401);
    if (user.mustChangePassword && !allowPendingPassword) return jsonError('PASSWORD_CHANGE_REQUIRED', 403);
    return handler(request, user, context);
  };
}

/** Guarda la sesión en la cookie. El token no va en la respuesta. */
export function sessionResponse(token: string) {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, token, cookieOptions());
  return response;
}

export function clearSession<T extends NextResponse>(response: T) {
  response.cookies.set(SESSION_COOKIE, '', cookieOptions(0));
  return response;
}
```

**En una página:**

```tsx
export default async function OrdersPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const user = await requireUser(locale);
  const orders = await ordersService.list(user.id); // Siempre filtrado por su dueño.
  return <OrderList orders={orders} />;
}
```

---

## 6. Código: rutas

**`src/app/api/auth/login/route.ts`**

```ts
import type { NextRequest } from 'next/server';
import { authService } from '@/server/auth/auth.service';
import { isSameOrigin, jsonError, sessionResponse } from '@/server/auth/session';

export async function POST(request: NextRequest) {
  // Tampoco se puede entrar desde otra web: dejaría a alguien dentro de una cuenta que no es la suya.
  if (!isSameOrigin(request)) return jsonError('FORBIDDEN_ORIGIN', 403);

  const { email, password } = await request.json().catch(() => ({}));
  if (typeof email !== 'string' || typeof password !== 'string' || email.length > 254 || password.length > 200) {
    return jsonError('INVALID_DATA', 400);
  }

  // En Vercel esta cabecera es de fiar. En otro servidor, comprobar que la escribe él y no quien llama.
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'desconocida';
  const { token, error } = await authService.signIn({ email, password, ip });
  if (error) return jsonError(error, error === 'TOO_MANY_ATTEMPTS' ? 429 : 401);
  return sessionResponse(token);
}
```

**`src/app/api/auth/logout/route.ts`**

```ts
import { NextResponse, type NextRequest } from 'next/server';
import { authService } from '@/server/auth/auth.service';
import { clearSession, getUser, isSameOrigin, jsonError } from '@/server/auth/session';

/** Cierra la sesión en todos los dispositivos; con `scope: "device"`, solo en este. */
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return jsonError('FORBIDDEN_ORIGIN', 403);
  const { scope } = await request.json().catch(() => ({}));

  if (scope !== 'device') {
    try {
      const user = await getUser();
      if (user) await authService.signOut(user.id);
    } catch (error) {
      // Aunque falle la base de datos, de este dispositivo se sale.
      console.error('No se han podido cerrar las demás sesiones:', error);
    }
  }
  return clearSession(NextResponse.json({ ok: true }));
}
```

**`src/app/api/auth/expired/route.ts`**

```ts
import { NextResponse, type NextRequest } from 'next/server';
import { APP } from '@/config/app';
import { clearSession, getUser } from '@/server/auth/session';

/** Borra la cookie de una sesión anulada y va al login. Una página no puede hacerlo. */
export async function GET(request: NextRequest) {
  const requested = request.nextUrl.searchParams.get('locale');
  const locale = APP.locales.find((code) => code === requested) ?? APP.defaultLocale;

  // Solo si de verdad no vale: un enlace puesto en otra web no puede cerrar la sesión.
  if (await getUser()) return NextResponse.redirect(new URL(`/${locale}`, request.url));
  return clearSession(NextResponse.redirect(new URL(`/${locale}/login`, request.url)));
}
```

**`src/app/api/auth/password/route.ts`**

```ts
import { authService } from '@/server/auth/auth.service';
import { jsonError, sessionResponse, withUser } from '@/server/auth/session';

export const POST = withUser(
  async (request, user) => {
    const { current, next } = await request.json().catch(() => ({}));
    if (typeof current !== 'string' || typeof next !== 'string') return jsonError('INVALID_DATA', 400);

    const { token, error } = await authService.changePassword(user.id, current, next);
    // 400 y no 401: la sesión es buena, lo que falla es la contraseña escrita.
    if (error) return jsonError(error, error === 'TOO_MANY_ATTEMPTS' ? 429 : 400);
    return sessionResponse(token);
  },
  { allowPendingPassword: true },
);
```

---

## 7. Código: navegador

**`src/lib/auth-client.ts`**

```ts
import { APP } from '@/config/app';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** Aviso de que el servidor ya no acepta la sesión. Lo atiende `SessionWatcher`. */
export const SESSION_ENDED = 'auth:logout';

/** Todas las llamadas del navegador pasan por aquí. */
export async function request<T>(url: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    // En el login, un 401 es una contraseña mal escrita, no una sesión cerrada.
    if (response.status === 401 && url !== '/api/auth/login') window.dispatchEvent(new Event(SESSION_ENDED));
    throw new ApiError(data.message ?? 'ERROR', response.status);
  }
  return data as T;
}

export const authClient = {
  login: (email: string, password: string) => request('/api/auth/login', 'POST', { email, password }),
  logout: (scope: 'all' | 'device' = 'all') => request('/api/auth/logout', 'POST', { scope }),
  changePassword: (current: string, next: string) => request('/api/auth/password', 'POST', { current, next }),
};

/** Lo que se guarda en el dispositivo y es de la cuenta: borradores, pendientes de enviar… */
const PRIVATE_KEYS: string[] = [];

/** Al salir no queda nada de la cuenta. Las preferencias (vista, grupos plegados) se conservan. */
export async function clearSessionData() {
  try {
    PRIVATE_KEYS.forEach((key) => localStorage.removeItem(`${APP.storage}:${key}`));
    // Páginas guardadas para verlas sin conexión, si las hay.
    if ('caches' in window) await Promise.all((await caches.keys()).map((key) => caches.delete(key)));
  } catch (error) {
    console.error('No se han podido borrar los datos del dispositivo:', error);
  }
}

/**
 * Cambia de página recargando, a propósito: vacía lo que Next.js tiene en memoria, y con
 * `replace` la pantalla anterior no se queda en «atrás».
 */
export const leaveTo = (path: string) => window.location.replace(path);
```

**`src/components/auth/logout-button.tsx`**

```tsx
'use client';

import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { authClient, clearSessionData, leaveTo } from '@/lib/auth-client';

export function LogoutButton() {
  const t = useTranslations('Session');
  const locale = useLocale();
  const [leaving, setLeaving] = useState(false);

  async function logout() {
    setLeaving(true);
    try {
      await authClient.logout();
    } catch {
      // Sin respuesta la cookie sigue ahí: no se puede decir que se ha salido.
      toast.error(t('logoutError'));
      setLeaving(false);
      return;
    }
    await clearSessionData();
    leaveTo(`/${locale}/login`);
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      disabled={leaving}
      onClick={logout}
      title={t('logout')}
      className="h-9 w-9 shrink-0 text-muted-foreground hover:border-danger/30 hover:bg-danger/10 hover:text-danger"
    >
      <LogOut aria-hidden />
      <span className="sr-only">{t('logout')}</span>
    </Button>
  );
}
```

Salir no pide confirmación: volver a entrar es fácil. Si hay cosas sin enviar, sí, porque se perderían.

**`src/components/auth/session-watcher.tsx`**

```tsx
'use client';

import { useEffect } from 'react';
import { useLocale } from 'next-intl';
import { SESSION_ENDED, clearSessionData, leaveTo } from '@/lib/auth-client';

/** Si la sesión se cierra desde otro sitio, limpia el dispositivo y va al login. */
export function SessionWatcher() {
  const locale = useLocale();

  useEffect(() => {
    async function onEnded() {
      await clearSessionData();
      leaveTo(`/api/auth/expired?locale=${locale}`);
    }
    // «Atrás» puede enseñar la página tal como estaba, sin pedirla: se vuelve a comprobar.
    function onShow(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload();
    }
    window.addEventListener(SESSION_ENDED, onEnded);
    window.addEventListener('pageshow', onShow);
    return () => {
      window.removeEventListener(SESSION_ENDED, onEnded);
      window.removeEventListener('pageshow', onShow);
    };
  }, [locale]);

  return null;
}
```

### Con el menú

El marco de [MENU.md](MENU.md), con la sesión puesta:

**`src/app/[locale]/(app)/layout.tsx`**

```tsx
import { LogoutButton } from '@/components/auth/logout-button';
import { SessionWatcher } from '@/components/auth/session-watcher';
import { AppShell } from '@/components/menu/app-shell';
import { requireUser } from '@/server/auth/session';

export default async function AppLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  await requireUser(locale);
  // Aquí, las que permita el papel de la cuenta.
  const allowed = ['home', 'orders', 'customers', 'invoices'];
  return (
    <AppShell allowed={allowed} logout={<LogoutButton />}>
      <SessionWatcher />
      {children}
    </AppShell>
  );
}
```

### La página de entrar

- Una tarjeta centrada (`max-w-md`), con el logo, los dos campos y el botón. Idioma y tema, arriba a la derecha.
- **Que funcione el gestor de contraseñas:** `autoComplete="username"` y `"current-password"`, `name` en los campos y un `<form>` de verdad.
- `method="post"` en el formulario: si se envía antes de que cargue el código, la contraseña no acaba en la dirección.
- El error, en la propia tarjeta con `role="alert"`, no solo en un aviso que desaparece. No se borra lo escrito.
- El botón se queda en espera hasta que cambia la página, no solo hasta que responde el servidor.
- Tres errores distintos: datos incorrectos, demasiados intentos y sin conexión. Nunca «el correo no existe».

**`src/components/auth/login-form.tsx`**

```tsx
'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError, authClient, leaveTo } from '@/lib/auth-client';

const KNOWN_ERRORS = ['WRONG_CREDENTIALS', 'TEMP_PASSWORD_EXPIRED', 'TOO_MANY_ATTEMPTS'];

export function LoginForm() {
  const t = useTranslations('Session');
  const locale = useLocale();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setLoading(true);
    setError(null);
    try {
      await authClient.login(String(data.get('email')), String(data.get('password')));
      // Sin quitar la espera: la página está cambiando.
      leaveTo(`/${locale}`);
    } catch (reason) {
      const code = reason instanceof ApiError && KNOWN_ERRORS.includes(reason.message) ? reason.message : 'UNKNOWN';
      setError(t(`errors.${code}`));
      setLoading(false);
    }
  }

  return (
    <form method="post" onSubmit={submit} className="space-y-5">
      <div className="space-y-2">
        <label htmlFor="email" className="text-sm font-medium">
          {t('email')}
        </label>
        <Input id="email" name="email" type="email" autoComplete="username" autoCapitalize="none" required />
      </div>
      <div className="space-y-2">
        <label htmlFor="password" className="text-sm font-medium">
          {t('password')}
        </label>
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      {error && (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex justify-end">
        <Button type="submit" disabled={loading}>
          {loading && <Loader2 aria-hidden className="animate-spin" />}
          {t('login')}
        </Button>
      </div>
    </form>
  );
}
```

**`src/app/[locale]/login/page.tsx`**

```tsx
import { getTranslations } from 'next-intl/server';
import { LoginForm } from '@/components/auth/login-form';
import { APP } from '@/config/app';

export default async function LoginPage() {
  const t = await getTranslations('Session');
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background p-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 shadow-sm">
        {/* Aquí, el logo de la web. */}
        <h1 className="text-center text-2xl font-bold tracking-tight">{APP.name}</h1>
        <p className="mb-8 mt-2 text-center text-sm text-muted-foreground">{t('subtitle')}</p>
        <LoginForm />
      </div>
    </main>
  );
}
```

### Textos

**`messages/es.json`**

```json
{
  "Session": {
    "subtitle": "Entra con tu cuenta",
    "email": "Correo",
    "password": "Contraseña",
    "login": "Entrar",
    "logout": "Cerrar sesión",
    "logoutError": "No se ha podido cerrar la sesión. Comprueba la conexión y vuelve a intentarlo.",
    "errors": {
      "WRONG_CREDENTIALS": "El correo o la contraseña no son correctos.",
      "TEMP_PASSWORD_EXPIRED": "Esta contraseña temporal ha caducado. Pide otra.",
      "TOO_MANY_ATTEMPTS": "Demasiados intentos. Espera un minuto y vuelve a probar.",
      "UNKNOWN": "No se ha podido entrar. Comprueba la conexión y vuelve a intentarlo."
    }
  }
}
```

---

## 8. Contraseñas temporales

Para webs en las que las cuentas las crea quien administra. Si cada uno se registra solo, este punto sobra.

1. Se genera con `temporaryPassword()` y se guarda con `setPassword(id, hash, caduca)`, a 7 días (`TEMP_PASSWORD_DAYS`).
2. **Se enseña una sola vez.** Si se pierde, se genera otra.
3. Con ella solo se puede ir a `/es/cambiar-contrasena`: `requireUser` lleva allí y `withUser` rechaza lo demás.
4. Esa página usa `requireUser(locale, { allowPendingPassword: true })`, va fuera de `(app)` y llama a `authClient.changePassword`. Lleva también el botón de salir.
5. Al cambiarla se cierran las demás sesiones y se sigue en esta.

Restablecer la contraseña de alguien es lo mismo: una temporal nueva, que además le cierra las sesiones.

En los campos de la nueva, `autoComplete="new-password"`, para que el gestor proponga una. Mínimo 8 caracteres, sin obligar a mayúsculas ni símbolos: lo que cuenta es que sea larga.

---

## 9. Con API aparte

Las reglas son las mismas. Cambia **quién** hace cada cosa.

| Pieza | Solo Next.js | Con API |
|---|---|---|
| Firmar y comprobar el token | La web | La API. La web solo guarda la cookie y lee la caducidad |
| `SESSION_SECRET` | En la web | **Solo en la API** |
| Cuentas, contraseñas e intentos | `server/auth/` | Módulo `auth` de la API, con las mismas funciones |
| `login`, `logout`, `password` | Llaman al servicio | Llaman a la API y ponen o borran la cookie |
| Renovar | `createToken` en `proxy.ts` | `POST /auth/refresh` de la API |
| `withUser` | En cada ruta | Un `AuthGuard` en la API, puesto para todas las rutas |
| Peticiones del navegador | `/api/…` | `/api/backend/…`, que añade el token y reenvía |

**El intermediario.** El navegador no habla con la API: habla con esta ruta.

**`src/app/api/backend/[...path]/route.ts`**

```ts
import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/lib/session-token';
import { clearSession, isSameOrigin, jsonError } from '@/server/auth/session';

/**
 * Lo único que se puede pedir desde el navegador. **Nunca `auth`:** renovar o cambiar la
 * contraseña devuelve un token en la respuesta, y justo eso no lo puede leer ningún script.
 */
const ALLOWED = ['orders', 'customers'];

async function forward(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  if (request.method !== 'GET' && !isSameOrigin(request)) return jsonError('FORBIDDEN_ORIGIN', 403);

  const { path } = await params;
  // Sin `..`, que saltaría de una ruta permitida a otra que no lo está.
  if (!ALLOWED.includes(path[0]) || path.some((part) => part === '.' || part === '..')) {
    return jsonError('NOT_FOUND', 404);
  }

  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const target = `${process.env.API_URL}/${path.map(encodeURIComponent).join('/')}${request.nextUrl.search}`;
  const answer = await fetch(target, {
    method: request.method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: request.method === 'GET' ? undefined : await request.text(),
    cache: 'no-store',
  }).catch(() => null);
  if (!answer) return jsonError('API_UNAVAILABLE', 502);

  const response = new NextResponse(answer.status === 204 ? null : await answer.text(), {
    status: answer.status,
    headers: { 'Content-Type': answer.headers.get('Content-Type') ?? 'application/json' },
  });
  return answer.status === 401 ? clearSession(response) : response;
}

export { forward as GET, forward as POST, forward as PATCH, forward as PUT, forward as DELETE };
```

`isSameOrigin`, `jsonError` y `clearSession` son los del punto 5. En una web con API, ese archivo se queda sin lo que usa el servicio.

**Tres cosas que se olvidan:**

1. **La IP.** A la API todas las peticiones le llegan desde el servidor de la web: el límite por IP contaría a todos como uno. La web le pasa la IP del usuario en una cabecera, junto con una clave que comparten (`CLIENT_IP_SECRET`). Sin la clave correcta, la API no hace caso a esa cabecera.
2. **La API se protege sola.** Se puede llamar sin pasar por la web, así que el límite de intentos y los permisos están allí.
3. **`/api/auth/expired`** pregunta a la API si el token vale antes de borrar la cookie.

---

## 10. Qué no incluye

| Falta | Al añadirlo |
|---|---|
| **Entrar con Google o con huella** | Es mejor que las contraseñas. Lo de después de entrar no cambia: se comprueba quién es y se llama a `createToken` |
| **Registrarse** | Confirmar el correo antes de dejar entrar. La misma respuesta si el correo ya tenía cuenta |
| **«He olvidado mi contraseña»** | La misma respuesta exista o no el correo. Enlace de un solo uso, que caduca en una hora y guardado cifrado. Limitar los envíos. Al cambiarla, `setPassword` cierra las sesiones |
| **Verificación en dos pasos** | Obligatoria, al menos, para quien administra |
| **Volver a la pantalla que se pedía** | Solo direcciones de la propia web: que empiecen por `/` y no por `//` ni `/\`. Si no, un enlace trampa puede llevar fuera |

---

## 11. Tests

**`src/lib/session-token.test.ts`**

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SESSION_SECONDS, createToken, readToken, shouldRenew } from './session-token';

const DAY = 86_400_000;
const user = { userId: 'u1', version: 3 };

describe('token de sesión', () => {
  beforeEach(() => vi.stubEnv('SESSION_SECRET', 'a'.repeat(48)));

  it('guarda la cuenta y su versión', async () => {
    expect(await readToken(await createToken(user))).toMatchObject(user);
  });

  it('no acepta uno caducado, cambiado o firmado con otra clave', async () => {
    const token = await createToken(user);
    const [head, , signature] = token.split('.');
    const other = btoa(JSON.stringify({ sub: 'u2', ver: 3, iat: 1, exp: 9_999_999_999 })).replace(/=/g, '');
    expect(await readToken(`${head}.${other}.${signature}`)).toBeNull();
    expect(await readToken(await createToken(user, Date.now() - SESSION_SECONDS * 1000 - DAY))).toBeNull();
    expect(await readToken('cualquier-cosa')).toBeNull();
    vi.stubEnv('SESSION_SECRET', 'b'.repeat(48));
    expect(await readToken(token)).toBeNull();
  });

  it('se renueva pasada la mitad, no antes', async () => {
    const session = (await readToken(await createToken(user)))!;
    const half = (SESSION_SECONDS * 1000) / 2;
    expect(shouldRenew(session, session.issuedAt * 1000 + half - DAY)).toBe(false);
    expect(shouldRenew(session, session.issuedAt * 1000 + half + 1000)).toBe(true);
  });

  it('sin una clave larga, falla en lugar de firmar', async () => {
    vi.stubEnv('SESSION_SECRET', 'corta');
    await expect(async () => createToken(user)).rejects.toThrow('SESSION_SECRET');
  });
});
```

**Del servicio** (con el repositorio simulado):
- El mismo error con un correo que no existe, una contraseña mala y una cuenta desactivada.
- El sexto intento de un correo en un minuto se rechaza, aunque la contraseña sea buena.
- Una contraseña temporal caducada solo se avisa a quien la sabe.
- Al salir o al cambiar la contraseña, un token anterior deja de valer.

**De navegador:**
- Entrar, ver la página principal, salir; y «atrás» no vuelve a enseñarla.
- Sin sesión, una dirección privada lleva al login.
- Con dos navegadores: se sale en uno y el otro acaba en el login.
- El token no está al alcance de los scripts: `document.cookie` no lo contiene.

En las pruebas de navegador se entra muchas veces seguidas: `LOGIN_RATE_LIMIT=1000`, **solo ahí**.

---

## 12. Antes de darlo por hecho

- [ ] Todas las páginas privadas llaman a `requireUser` y todas las rutas usan `withUser`. Buscar las que no.
- [ ] La cookie sale como `HttpOnly`, `Secure` y `SameSite=Lax` en producción.
- [ ] Un correo que existe y otro que no dan el mismo error y tardan parecido.
- [ ] Tras seis intentos seguidos se pide esperar, y al minuto se puede volver a entrar.
- [ ] Al salir en un dispositivo, el otro se cierra.
- [ ] Al salir, «atrás» no enseña datos y en el dispositivo no queda nada de la cuenta.
- [ ] Con la base de datos parada sale un error, no el login.
- [ ] El gestor de contraseñas ofrece guardar y rellenar.
- [ ] `SESSION_SECRET` es distinta en local, en pruebas y en producción, y no está en git.
- [ ] `LOGIN_RATE_LIMIT` no está puesta en producción.
- [ ] El formulario se usa con el teclado y el error se lee en voz alta.

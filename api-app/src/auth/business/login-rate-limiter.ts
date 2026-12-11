import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { LoginAttemptRepository } from '../persistence/login-attempt.repository.js';

const LIMIT = 10;
/** Por correo, más estricto: frena a quien prueba contraseñas de una cuenta desde muchas IP. */
export const EMAIL_LIMIT = 5;
const WINDOW_MS = 60_000;

const tooMany = () =>
  new HttpException('Demasiados intentos', HttpStatus.TOO_MANY_REQUESTS);

/**
 * Freno a la fuerza bruta en el login: 10 intentos por minuto por IP.
 * La cuenta se guarda en la base de datos, así vale para todas las instancias de Vercel.
 * Si la base de datos falla (o aún no se ha aplicado la migración), cuenta en memoria
 * en esa instancia, como antes: el login nunca se queda sin freno ni bloqueado por esto.
 */
@Injectable()
export class LoginRateLimiter {
  private readonly logger = new Logger(LoginRateLimiter.name);
  private readonly hits = new Map<string, number[]>();

  constructor(private readonly attempts: LoginAttemptRepository) {}

  /** Cuenta un intento de `key` (la IP o el correo); lanza 429 si ya ha agotado los del minuto. */
  async hit(key: string, limit = LIMIT): Promise<boolean> {
    const now = Date.now();

    let count: number;
    try {
      count = await this.attempts.countSince(key, new Date(now - WINDOW_MS));
    } catch (error) {
      this.logger.warn(
        `Límite de login en memoria (base de datos no disponible): ${String(error)}`,
      );
      return this.inMemory(key, now, limit);
    }

    if (count >= limit) throw tooMany();
    try {
      await this.attempts.record(key, new Date(now), new Date(now - WINDOW_MS));
    } catch (error) {
      this.logger.warn(
        `No se pudo guardar el intento de login: ${String(error)}`,
      );
    }
    return true;
  }

  /** Cuenta en memoria de esta instancia (respaldo). */
  private inMemory(key: string, now: number, limit: number): boolean {
    const recent = (this.hits.get(key) ?? []).filter(
      (t) => now - t < WINDOW_MS,
    );

    if (recent.length >= limit) {
      this.hits.set(key, recent);
      throw tooMany();
    }

    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 1000) {
      for (const [k, times] of this.hits) {
        if (times.every((t) => now - t >= WINDOW_MS)) this.hits.delete(k);
      }
    }
    return true;
  }
}

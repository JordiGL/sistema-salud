import { Injectable } from '@nestjs/common';
import { BackupStateRepository } from '../persistence/backup-state.repository.js';

const DAY_MS = 86_400_000;
/** Con más días sin copia, se avisa a los administradores. Se repite cada tantos días. */
export const MAX_BACKUP_DAYS = 3;

export interface BackupStatus {
  lastAt: Date | null;
  /** Hace demasiado de la última, o no hay ninguna apuntada. */
  late: boolean;
}

const limitAt = (now: Date) =>
  new Date(now.getTime() - MAX_BACKUP_DAYS * DAY_MS);

/** La copia se hace en un ordenador: si está apagado no falla nada, simplemente no hay copia. */
@Injectable()
export class BackupService {
  constructor(private readonly state: BackupStateRepository) {}

  async status(now = new Date()): Promise<BackupStatus> {
    const lastAt = await this.state.lastAt();
    return { lastAt, late: !lastAt || lastAt < limitAt(now) };
  }

  /** Días sin copia si toca avisar ahora (y queda apuntado que se ha avisado); si no, null. */
  async daysToWarn(now: Date): Promise<number | null> {
    const lastAt = await this.state.claimWarning(now, limitAt(now));
    return lastAt && Math.floor((now.getTime() - lastAt.getTime()) / DAY_MS);
  }
}

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { subject } from '@casl/ability';
import { defineAbility } from '../../permissions/abilities.js';
import { UserRepository } from '../../auth/persistence/user.repository.js';
import { PasskeyRepository } from '../../auth/persistence/passkey.repository.js';
import {
  generateTemporaryPassword,
  hashPassword,
  temporaryPasswordExpiry,
} from '../../auth/business/passwords.js';
import {
  enabledModules,
  isModule,
  type AppModule,
} from '../../auth/business/modules.js';

/** Lo que ve el administrador de cada cuenta: nada de perfiles ni datos de salud. */
export interface AccountSummary {
  id: string;
  email: string;
  name: string | null;
  isAdmin: boolean;
  disabled: boolean;
  mustChangePassword: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  /** Módulos activos (los administradores, siempre todos). */
  modules: AppModule[];
  /** Perfiles de los que es la única propietaria activa (solo el número). */
  soleOwnerProfiles: number;
  /** Dispositivos con huella (solo el número). */
  passkeys: number;
}

const summary = (
  user: {
    id: string;
    email: string;
    name: string | null;
    isAdmin: boolean;
    disabledAt: Date | null;
    mustChangePassword: boolean;
    lastLoginAt: Date | null;
    createdAt: Date;
  },
  disabledModules: readonly string[] = [],
  soleOwnerProfiles = 0,
  passkeys = 0,
): AccountSummary => ({
  id: user.id,
  email: user.email,
  name: user.name,
  isAdmin: user.isAdmin,
  disabled: user.disabledAt !== null,
  mustChangePassword: user.mustChangePassword,
  lastLoginAt: user.lastLoginAt,
  createdAt: user.createdAt,
  modules: enabledModules(user.isAdmin, disabledModules),
  soleOwnerProfiles,
  passkeys,
});

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Gestión de cuentas (solo administradores). Las contraseñas temporales se devuelven una
 * sola vez, al crearlas: no se guardan en claro en ningún sitio.
 */
@Injectable()
export class AccountsService {
  constructor(
    private readonly users: UserRepository,
    private readonly passkeys: PasskeyRepository,
  ) {}

  async list(): Promise<AccountSummary[]> {
    const [users, disabled, sole, passkeys] = await Promise.all([
      this.users.findAll(),
      this.users.findDisabledModules(),
      this.users.soleOwnerCounts(),
      this.passkeys.countByUser(),
    ]);
    return users.map((user) =>
      summary(
        user,
        disabled.get(user.id),
        sole.get(user.id) ?? 0,
        passkeys.get(user.id) ?? 0,
      ),
    );
  }

  async create(
    email: string,
    name?: string,
  ): Promise<{ account: AccountSummary; temporaryPassword: string }> {
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL.test(cleanEmail)) throw new BadRequestException('INVALID_EMAIL');
    if (await this.users.findByEmail(cleanEmail)) {
      throw new ConflictException('EMAIL_IN_USE');
    }
    const temporaryPassword = generateTemporaryPassword();
    const user = await this.users.create({
      email: cleanEmail,
      name: name?.trim() || null,
      password: await hashPassword(temporaryPassword),
      mustChangePassword: true,
      tempPasswordExpiresAt: temporaryPasswordExpiry(),
    });
    return { account: summary(user), temporaryPassword };
  }

  /**
   * Nueva contraseña temporal; las sesiones abiertas de esa cuenta se cierran y sus
   * huellas se borran (móvil perdido o acceso sospechoso).
   */
  async resetPassword(id: string): Promise<{ temporaryPassword: string }> {
    await this.find(id);
    const temporaryPassword = generateTemporaryPassword();
    // Antes del cambio: si fallara, se repite y no queda ninguna huella olvidada.
    await this.passkeys.deleteAll(id);
    await this.users.update(
      id,
      {
        password: await hashPassword(temporaryPassword),
        mustChangePassword: true,
        tempPasswordExpiresAt: temporaryPasswordExpiry(),
      },
      true,
    );
    return { temporaryPassword };
  }

  /**
   * Desactivar/reactivar o dar/quitar el permiso de administrador. A la propia cuenta no
   * se le puede hacer ninguna de las dos cosas: así siempre queda al menos un administrador
   * activo (quien hace el cambio).
   */
  async update(
    actorId: string,
    id: string,
    changes: { disabled?: boolean; isAdmin?: boolean },
  ): Promise<AccountSummary> {
    const user = await this.find(id);
    const actor = defineAbility({ id: actorId, isAdmin: true }, null);
    const target = () => subject('Account', { id });
    if (
      (changes.disabled === true && !actor.can('disable', target())) ||
      (changes.isAdmin === false && !actor.can('demote', target()))
    ) {
      throw new BadRequestException('CANNOT_CHANGE_SELF');
    }
    const disabling = changes.disabled === true && user.disabledAt === null;
    if (changes.disabled === true) await this.passkeys.deleteAll(id);
    const updated = await this.users.update(
      id,
      {
        ...(changes.disabled !== undefined
          ? { disabledAt: changes.disabled ? new Date() : null }
          : {}),
        ...(changes.isAdmin !== undefined ? { isAdmin: changes.isAdmin } : {}),
      },
      // Al desactivarla se cierran sus sesiones.
      disabling,
    );
    return this.withModules(updated);
  }

  /**
   * Activa o desactiva un módulo para una cuenta. Los administradores los tienen siempre
   * todos. Al desactivar las alertas se quitan sus dispositivos suscritos.
   */
  async setModule(
    id: string,
    module: string,
    enabled: boolean,
  ): Promise<AccountSummary> {
    if (!isModule(module)) throw new NotFoundException('Módulo no encontrado');
    const user = await this.find(id);
    if (user.isAdmin) throw new BadRequestException('ADMIN_HAS_ALL_MODULES');
    await this.users.setModuleDisabled(id, module, !enabled);
    if (module === 'alerts' && !enabled) {
      await this.users.deletePushSubscriptions(id);
    }
    return this.withModules(user);
  }

  private async withModules(
    user: Parameters<typeof summary>[0],
  ): Promise<AccountSummary> {
    const [disabled, sole, passkeys] = await Promise.all([
      this.users.findDisabledModules(user.id),
      this.users.soleOwnerCounts(),
      this.passkeys.countByUser(),
    ]);
    return summary(
      user,
      disabled.get(user.id),
      sole.get(user.id) ?? 0,
      passkeys.get(user.id) ?? 0,
    );
  }

  private async find(id: string) {
    const user = await this.users.findById(id);
    if (!user) throw new NotFoundException('Cuenta no encontrada');
    return user;
  }
}

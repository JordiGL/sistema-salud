import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ProfileRepository,
  type AlertPreferences,
} from '../persistence/profile.repository.js';
import { UserRepository } from '../../auth/persistence/user.repository.js';
import { toRole, type ProfileRole } from './roles.js';

const MAX_NAME = 60;

/** `ana@gmail.com` → `a•••@gmail.com`. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at < 1) return '•••';
  return `${email[0]}•••${email.slice(at)}`;
}

function cleanName(name: string): string {
  const clean = name.trim();
  if (!clean || clean.length > MAX_NAME) {
    throw new BadRequestException('INVALID_NAME');
  }
  return clean;
}

/**
 * Perfiles y quién tiene acceso a cada uno. Solo el propietario da, cambia o quita accesos;
 * cualquiera puede dejar un perfil compartido con él. Siempre queda al menos un propietario.
 */
@Injectable()
export class ProfilesService {
  constructor(
    private readonly repository: ProfileRepository,
    private readonly users: UserRepository,
  ) {}

  /** Permiso de la cuenta sobre el perfil, o null si no tiene acceso. */
  async getRole(
    profileId: string,
    userId: string,
  ): Promise<ProfileRole | null> {
    const role = await this.repository.findRole(profileId, userId);
    return role === null ? null : toRole(role);
  }

  /** Nombre del perfil (para los avisos), o null si ya no existe. */
  async getName(profileId: string): Promise<string | null> {
    return this.repository.findName(profileId);
  }

  /** Perfiles a los que tiene acceso la cuenta, con su permiso y sus avisos. */
  listForUser(userId: string) {
    return this.repository.findForUser(userId);
  }

  create(userId: string, name: string) {
    return this.repository.create(cleanName(name), userId);
  }

  async rename(actorRole: ProfileRole, profileId: string, name: string) {
    assertOwner(actorRole);
    const clean = cleanName(name);
    await this.repository.rename(profileId, clean);
    return { id: profileId, name: clean };
  }

  /** Qué se perdería al borrar el perfil (solo el propietario). */
  async deletionSummary(
    actorId: string,
    actorRole: ProfileRole,
    profileId: string,
  ) {
    assertOwner(actorRole);
    const [data, members] = await Promise.all([
      this.repository.countData(profileId),
      this.repository.findMembers(profileId),
    ]);
    return {
      ...data,
      /** Quienes perderían el acceso (sin contar a quien borra). */
      others: members
        .filter((m) => m.userId !== actorId)
        .map((m) => m.name ?? m.email),
    };
  }

  /** Borra el perfil con todos sus datos. No se puede deshacer. */
  async deleteProfile(actorRole: ProfileRole, profileId: string) {
    assertOwner(actorRole);
    await this.repository.delete(profileId);
  }

  /**
   * Quién tiene acceso (lo ve cualquiera con acceso al perfil). Los correos, solo el
   * propietario (lo necesita para dar acceso) y cada uno el suyo; los demás ven el nombre
   * o, si la cuenta no tiene, el correo con la mitad oculta.
   */
  async listMembers(
    profileId: string,
    actorId: string,
    actorRole: ProfileRole,
  ) {
    const members = await this.repository.findMembers(profileId);
    if (actorRole === 'owner') return members;
    return members.map((member) => ({
      ...member,
      email:
        member.userId === actorId
          ? member.email
          : member.name
            ? null
            : maskEmail(member.email),
    }));
  }

  /** Da acceso a una cuenta que ya existe, por su correo. Las cuentas las crea el administrador. */
  async addMember(
    actorRole: ProfileRole,
    profileId: string,
    email: string,
    role: string,
  ) {
    assertOwner(actorRole);
    const newRole = parseRole(role);
    const user = await this.users.findByEmail(email);
    if (!user) throw new NotFoundException('ACCOUNT_NOT_FOUND');
    if (await this.repository.findRole(profileId, user.id)) {
      throw new ConflictException('ALREADY_MEMBER');
    }
    await this.repository.addMember(profileId, user.id, newRole);
    // Solo el propietario llega aquí: ve los correos completos.
    return this.repository.findMembers(profileId);
  }

  async changeRole(
    actorRole: ProfileRole,
    profileId: string,
    userId: string,
    role: string,
  ) {
    assertOwner(actorRole);
    const newRole = parseRole(role);
    const current = await this.memberRole(profileId, userId);
    if (current === 'owner' && newRole !== 'owner') {
      await this.assertAnotherOwner(profileId);
    }
    await this.repository.setRole(profileId, userId, newRole);
    // Solo el propietario llega aquí: ve los correos completos.
    return this.repository.findMembers(profileId);
  }

  /** El propietario quita a alguien, o cualquiera se quita a sí mismo (dejar el perfil). */
  async removeMember(
    actorId: string,
    actorRole: ProfileRole,
    profileId: string,
    userId: string,
  ) {
    if (userId !== actorId) assertOwner(actorRole);
    if ((await this.memberRole(profileId, userId)) === 'owner') {
      await this.assertAnotherOwner(profileId);
    }
    await this.repository.removeMember(profileId, userId);
  }

  getAlerts(profileId: string, userId: string) {
    return this.repository.findAlerts(profileId, userId);
  }

  async updateAlerts(
    profileId: string,
    userId: string,
    prefs: AlertPreferences,
  ): Promise<AlertPreferences> {
    await this.repository.setAlerts(profileId, userId, prefs);
    return prefs;
  }

  private async memberRole(profileId: string, userId: string) {
    const role = await this.repository.findRole(profileId, userId);
    if (!role) throw new NotFoundException('Miembro no encontrado');
    return role;
  }

  /** Antes de que un propietario deje de serlo tiene que haber otro. */
  private async assertAnotherOwner(profileId: string) {
    const owners = (await this.repository.findMembers(profileId)).filter(
      (m) => m.role === 'owner',
    );
    if (owners.length < 2) throw new BadRequestException('LAST_OWNER');
  }
}

function assertOwner(role: ProfileRole) {
  if (role !== 'owner') throw new ForbiddenException('OWNER_ONLY');
}

function parseRole(role: string): ProfileRole {
  const parsed = toRole(role);
  if (!parsed) throw new BadRequestException('INVALID_ROLE');
  return parsed;
}

// Quién puede hacer qué (MEJORAS-15). Es el único sitio donde se definen los permisos:
// la API decide con estas reglas y la web usa una copia idéntica para ocultar botones.
// Por eso aquí no se importa nada de NestJS ni de React, solo CASL.
//
// Los módulos de cada cuenta NO van aquí: se comprueban aparte (ModuleGuard, useHasModule).
import {
  AbilityBuilder,
  createMongoAbility,
  type ForcedSubject,
  type MongoAbility,
} from '@casl/ability';

/** Permiso de la cuenta sobre un perfil. */
export type Role = 'owner' | 'editor' | 'viewer';

export type Action =
  | 'read'
  | 'create'
  | 'update'
  | 'delete'
  /** Probar el recordatorio en los propios dispositivos. */
  | 'test'
  /** Desactivar una cuenta. */
  | 'disable'
  /** Quitar el permiso de administrador. */
  | 'demote';

export type Subject =
  | 'Metric'
  | 'Event'
  | 'Thresholds'
  | 'Measures'
  /** Tipos de evento, contextos y lugares propios del perfil. */
  | 'Options'
  /** Plantillas de informe del perfil. */
  | 'ReportTemplate'
  | 'Profile'
  /** Accesos al perfil. */
  | 'Member'
  /** Avisos de un perfil que recibe la propia cuenta. */
  | 'ProfileAlerts'
  | 'Reminder'
  /** Bases en casa del perfil. */
  | 'Device'
  /** Cuentas de usuario (administración). */
  | 'Account';

type Target =
  | Subject
  | ({ userId: string } & ForcedSubject<'Member'>)
  | ({ id: string } & ForcedSubject<'Account'>);

export type AppAbility = MongoAbility<[Action, Target]>;

export interface Who {
  /** Cuenta con la sesión abierta. */
  id: string;
  isAdmin: boolean;
}

/**
 * Permisos de una cuenta, en el perfil donde tiene ese `role` (null: fuera de un perfil, o
 * sin acceso a él).
 */
export function defineAbility(who: Who, role: Role | null): AppAbility {
  const { can, cannot, build } = new AbilityBuilder<AppAbility>(
    createMongoAbility,
  );

  // Cualquier cuenta crea perfiles (y queda como propietaria).
  can('create', 'Profile');

  if (role) {
    can('read', [
      'Metric',
      'Event',
      'Thresholds',
      'Measures',
      'Options',
      'ReportTemplate',
      'Profile',
      'Member',
      'ProfileAlerts',
      'Reminder',
      'Device',
    ]);
    // Cosas de la propia cuenta: valen también para quien solo lee.
    can('update', 'ProfileAlerts');
    can('test', 'Reminder');
    can('delete', 'Member', { userId: who.id }); // dejar el perfil

    if (role === 'owner' || role === 'editor') {
      can(
        ['create', 'update', 'delete'],
        ['Metric', 'Event', 'Device', 'Options', 'ReportTemplate'],
      );
      can('update', ['Thresholds', 'Reminder']);
    }

    if (role === 'owner') {
      can('update', ['Measures', 'Profile']);
      can('delete', 'Profile');
      can(['create', 'update', 'delete'], 'Member');
    }
  }

  // Ser administrador no da acceso a los perfiles de nadie: solo a las cuentas.
  if (who.isAdmin) {
    can(['read', 'create', 'update', 'delete', 'disable', 'demote'], 'Account');
    // A la propia cuenta no: así siempre queda al menos un administrador activo.
    cannot(['disable', 'demote'], 'Account', { id: who.id });
  }

  return build();
}

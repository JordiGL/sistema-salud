// La tabla de MEJORAS-15, celda por celda: si alguien cambia una regla, falla la suya.
import { describe, it, expect } from 'vitest';
import { subject } from '@casl/ability';
import {
  defineAbility,
  type Action,
  type Role,
  type Subject,
} from './abilities.js';

const ME = { id: 'yo', isAdmin: false };
const ADMIN = { id: 'yo', isAdmin: true };
const ROLES = ['owner', 'editor', 'viewer'] as const;

/** Acción → papeles que pueden. Todo lo que no está aquí, está prohibido. */
const TABLE: Record<Subject, Partial<Record<Action, readonly Role[]>>> = {
  Metric: {
    read: ROLES,
    create: ['owner', 'editor'],
    update: ['owner', 'editor'],
    delete: ['owner', 'editor'],
  },
  Event: {
    read: ROLES,
    create: ['owner', 'editor'],
    update: ['owner', 'editor'],
    delete: ['owner', 'editor'],
  },
  Thresholds: { read: ROLES, update: ['owner', 'editor'] },
  Measures: { read: ROLES, update: ['owner'] },
  Options: {
    read: ROLES,
    create: ['owner', 'editor'],
    update: ['owner', 'editor'],
    delete: ['owner', 'editor'],
  },
  ReportTemplate: {
    read: ROLES,
    create: ['owner', 'editor'],
    update: ['owner', 'editor'],
    delete: ['owner', 'editor'],
  },
  Profile: {
    read: ROLES,
    create: ROLES,
    update: ['owner'],
    delete: ['owner'],
  },
  // «delete» sin decir a quién: todos pueden quitar a alguien (al menos a sí mismos).
  Member: {
    read: ROLES,
    create: ['owner'],
    update: ['owner'],
    delete: ROLES,
  },
  ProfileAlerts: { read: ROLES, update: ROLES },
  Reminder: { read: ROLES, update: ['owner', 'editor'], test: ROLES },
  Device: {
    read: ROLES,
    create: ['owner', 'editor'],
    update: ['owner', 'editor'],
    delete: ['owner', 'editor'],
  },
  Account: {},
};
const ACTIONS: Action[] = [
  'read',
  'create',
  'update',
  'delete',
  'test',
  'disable',
  'demote',
];

const CELLS = (Object.keys(TABLE) as Subject[]).flatMap((what) =>
  ACTIONS.flatMap((action) =>
    ROLES.map(
      (role) =>
        [
          role,
          action,
          what,
          TABLE[what][action]?.includes(role) ?? false,
        ] as const,
    ),
  ),
);

describe('defineAbility', () => {
  it.each(CELLS)('%s: %s %s → %s', (role, action, what, allowed) => {
    expect(defineAbility(ME, role).can(action, what)).toBe(allowed);
  });

  it('sin acceso al perfil solo se puede crear uno propio', () => {
    const ability = defineAbility(ME, null);
    for (const what of Object.keys(TABLE) as Subject[]) {
      for (const action of ACTIONS) {
        expect(ability.can(action, what)).toBe(
          what === 'Profile' && action === 'create',
        );
      }
    }
  });

  it('editor y lector solo pueden quitarse a sí mismos; el propietario, a cualquiera', () => {
    const mine = () => subject('Member', { userId: 'yo' });
    const other = () => subject('Member', { userId: 'otra' });
    for (const role of ['editor', 'viewer'] as const) {
      expect(defineAbility(ME, role).can('delete', mine())).toBe(true);
      expect(defineAbility(ME, role).can('delete', other())).toBe(false);
    }
    expect(defineAbility(ME, 'owner').can('delete', other())).toBe(true);
  });

  it('la administradora gestiona cuentas, pero no se desactiva ni se quita el permiso', () => {
    const ability = defineAbility(ADMIN, null);
    for (const action of ['read', 'create', 'update'] as const) {
      expect(ability.can(action, 'Account')).toBe(true);
    }
    const mine = () => subject('Account', { id: 'yo' });
    const other = () => subject('Account', { id: 'otra' });
    expect(ability.can('update', mine())).toBe(true);
    expect(ability.can('disable', mine())).toBe(false);
    expect(ability.can('demote', mine())).toBe(false);
    expect(ability.can('disable', other())).toBe(true);
    expect(ability.can('demote', other())).toBe(true);
  });

  it('ser administradora no da acceso a ningún dato de un perfil', () => {
    const ability = defineAbility(ADMIN, null);
    expect(ability.can('read', 'Metric')).toBe(false);
    expect(ability.can('read', 'Profile')).toBe(false);
  });
});

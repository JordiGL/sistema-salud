import {
  PERIPHERAL_TYPES,
  type Peripheral,
  type PeripheralType,
  type Seen,
} from '../persistence/device.repository.js';

export { PERIPHERAL_TYPES };
export type { PeripheralType };

export const MAX_PERIPHERALS = 10;

/**
 * Si un aparato visto es el añadido: por dirección o por nombre (algunos cambian de
 * dirección). Escrito a mano no tiene dirección: vale una parte del nombre, o la dirección
 * escrita. La base usa la misma regla (base-app, `matches_entry`).
 */
export function isSame(
  { address, name }: Pick<Peripheral, 'address' | 'name'>,
  seen: { address?: string; name?: string },
): boolean {
  const text = name.toLowerCase();
  const seenName = seen.name?.toLowerCase() ?? '';
  if (address) return seen.address === address || seenName === text;
  return seenName.includes(text) || seen.address?.toLowerCase() === text;
}

/** Pone el tipo a los escritos a mano en cuanto la base los ve. null: nada que cambiar. */
export function withTypes(
  list: Peripheral[],
  seen: Seen[],
): Peripheral[] | null {
  let changed = false;
  const typed = list.map((p) => {
    const type = p.type ?? seen.find((s) => isSame(p, s))?.type ?? null;
    changed ||= type !== p.type;
    return { ...p, type };
  });
  return changed ? typed : null;
}

/** Si la banda se sigue eligiendo sola: no se ha añadido ninguna (ni nada sin tipo conocido). */
export const bandIsAutomatic = (list: Peripheral[]) =>
  !list.some((p) => p.type === 'heart' || p.type === null);

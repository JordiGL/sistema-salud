'use client';

import { useSyncExternalStore } from 'react';
import { hasBluetooth } from '@/lib/bluetooth/device';

const subscribe = () => () => {};

/**
 * Un campo que se puede medir con un aparato: el botón de Bluetooth va dentro, a la derecha.
 * Sin Bluetooth en el navegador, el campo solo.
 */
export function DeviceAction({ action, width, buttonWidth = '@xl:w-24', children }: {
  action: React.ReactNode;
  /** Ancho del campo solo; con el botón dentro es algo más ancho. */
  width: string;
  buttonWidth?: string;
  /** El campo; recibe las clases de su ancho o las que dejan sitio al botón. */
  children: (inputClass: string) => React.ReactNode;
}) {
  const available = useSyncExternalStore(subscribe, hasBluetooth, () => false);

  if (!action || !available) return <>{children(width)}</>;

  return (
    <div className={`relative ${buttonWidth}`}>
      {/* Sin las flechas de subir y bajar del número, que caerían donde va el botón. */}
      {children('pl-1 pr-11 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none')}
      {/* Segmento pegado al borde derecho, parte del mismo campo. */}
      <div className="absolute inset-y-px right-px flex [&>button]:h-full [&>button]:w-11 [&>button]:rounded-l-none [&>button]:rounded-r-[calc(var(--radius)-1px)] [&>button]:border-0 [&>button]:border-l [&>button]:border-input [&>button]:bg-primary/15 [&>button]:text-primary [&>button]:shadow-none [&>button:hover]:bg-primary/25">
        {action}
      </div>
    </div>
  );
}

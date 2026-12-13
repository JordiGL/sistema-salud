'use client';

import { useItemMotion } from '@/lib/item-motion';

/** Elemento de una lista que se resalta al crearse y se funde al quitarse. */
export function MotionItem({ id, className = '', children }: { id: string; className?: string; children: React.ReactNode }) {
  const motion = useItemMotion(id);
  return <li className={`${className} ${motion}`}>{children}</li>;
}

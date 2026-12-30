'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Eye, EyeOff } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

/**
 * El ojo de un campo de contraseña: deja ver lo escrito si se quiere. `children` pinta el campo con el
 * `type` que toque, con hueco a la derecha (`pr-11`). Ver INPUTS.md.
 */
export function Reveal({ children }: { children: (type: 'password' | 'text') => React.ReactNode }) {
  const t = useTranslations('Password');
  const [visible, setVisible] = useState(false);
  const label = t(visible ? 'hide' : 'show');
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="relative">
      {children(visible ? 'text' : 'password')}
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-pressed={visible}
        onClick={() => setVisible(!visible)}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Icon size={18} aria-hidden />
      </button>
    </div>
  );
}

/** Un campo de contraseña como los demás, con su ojo. */
export function PasswordInput({ className, ...props }: Omit<React.ComponentProps<typeof Input>, 'type'>) {
  return <Reveal>{(type) => <Input type={type} autoCapitalize="none" spellCheck={false} {...props} className={cn('pr-11', className)} />}</Reveal>;
}

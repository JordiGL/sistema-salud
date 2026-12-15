import { useId } from 'react';

/** Logo del menú, igual que el de la pantalla de inicio (splash-screen.tsx) pero sin animación. */
export function BrandLogo({ large = false }: { large?: boolean }) {
    // El menú se monta dos veces (escritorio y panel móvil): cada degradado necesita su propio id.
    const gradientId = useId();

    return (
        <div className={large ? 'flex flex-col items-center gap-3' : 'flex items-center gap-2'}>
            <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={`shrink-0 ${large ? 'h-24 w-24' : 'h-9 w-9'}`}
            >
                <defs>
                    <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="var(--logo-from)" />
                        <stop offset="100%" stopColor="var(--logo-to)" />
                    </linearGradient>
                </defs>
                <path d="M2 12h3l2-3 3 10 4-14 3 7h5" stroke={`url(#${gradientId})`} />
            </svg>
            <span className={`flex items-center font-black tracking-tighter ${large ? 'text-5xl' : 'text-2xl'}`}>
                <span className="bg-gradient-to-r from-logo-from to-logo-to bg-clip-text text-transparent">Vital</span>
                <span className={`ml-1 inline-flex items-center rounded bg-logo-to font-bold leading-none text-logo-ink ${large ? 'px-2.5 py-1.5 text-2xl' : 'px-1.5 py-1 text-sm'}`}>
                    ai
                </span>
            </span>
        </div>
    );
}

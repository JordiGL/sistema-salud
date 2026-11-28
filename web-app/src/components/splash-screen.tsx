"use client";

import { useEffect, useState } from "react";

export function SplashScreen() {
    const [isVisible, setIsVisible] = useState(true);
    const [shouldRender, setShouldRender] = useState(true);

    useEffect(() => {
        // Ya se vio en esta sesión (el script del layout lo ha ocultado): se quita sin esperar.
        const root = document.documentElement;
        let seen = root.dataset.splashSeen === '1';
        try {
            seen = seen || sessionStorage.getItem('vitalai-splash') === '1';
            sessionStorage.setItem('vitalai-splash', '1');
        } catch {
            // Sin sessionStorage (modo privado estricto): se muestra cada vez.
        }
        if (seen) {
            const timer = setTimeout(() => setShouldRender(false), 0);
            return () => clearTimeout(timer);
        }

        // Evita el scroll mientras se muestra la pantalla inicial
        document.body.style.overflow = "hidden";

        const timer = setTimeout(() => {
            setIsVisible(false);
            document.body.style.overflow = "unset";
            // Se quita del DOM al acabar la transición
            setTimeout(() => {
                // Ya visto: si se vuelve a montar (cambio de idioma), el CSS lo oculta al instante.
                root.dataset.splashSeen = '1';
                setShouldRender(false);
            }, 500); // 500ms = duración de la transición
        }, 2000); // Se muestra 2 segundos

        return () => {
            clearTimeout(timer);
            document.body.style.overflow = "unset";
        };
    }, []);

    if (!shouldRender) return null;

    return (
        <div
            data-testid="splash"
            className={`[html[data-splash-seen]_&]:hidden fixed inset-0 z-[100] flex h-screen w-screen flex-col items-center justify-center bg-background transition-opacity duration-500 ${isVisible ? "opacity-100" : "opacity-0 pointer-events-none"
                }`}
        >
            <div className="w-24 h-24 md:w-32 md:h-32">
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    fill="none"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="w-full h-full"
                >
                    <style>
                        {`
              .health-pulse {
                stroke: url(#health-gradient-splash);
                stroke-dasharray: 100;
                stroke-dashoffset: 100;
                animation: draw 2s ease-in-out infinite;
              }
              @keyframes draw {
                0% { stroke-dashoffset: 100; }
                50% { stroke-dashoffset: 0; }
                100% { stroke-dashoffset: -100; }
              }
            `}
                    </style>
                    <defs>
                        <linearGradient id="health-gradient-splash" x1="0%" y1="0%" x2="100%" y2="0%">
                            <stop offset="0%" stopColor="var(--vital-ai)" />
                            <stop offset="100%" stopColor="var(--vital-main)" />
                        </linearGradient>
                    </defs>
                    <path d="M2 12h3l2-3 3 10 4-14 3 7h5" className="health-pulse" />
                </svg>
            </div>

            <div className="animate-pulse flex flex-col items-center">
                <h1 className="text-4xl md:text-5xl font-black tracking-tighter flex items-center">
                    <span className="bg-gradient-to-r from-vital-ai to-primary bg-clip-text text-transparent">
                        Vital
                    </span>
                    <span className="ml-1 px-3 rounded bg-vital-ai text-white text-xl md:text-2xl font-bold inline-flex items-center justify-center pb-1.5 pt-1.5 pl-2 leading-none">
                        ai
                    </span>
                </h1>
                <div className="mt-4 flex gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-vital-ai/40 animate-bounce [animation-delay:-0.3s]"></span>
                    <span className="w-1.5 h-1.5 rounded-full bg-vital-ai/60 animate-bounce [animation-delay:-0.15s]"></span>
                    <span className="w-1.5 h-1.5 rounded-full bg-vital-ai animate-bounce"></span>
                </div>
            </div>
        </div>
    );
}

"use client";

import { useEffect, useState } from "react";
import { markSplashDone } from "@/lib/splash";
import { SPLASH_KEY, SPLASH_MIN_HOLD_MS, SPLASH_MS, SPLASH_SEEN } from "@/lib/splash-script";

/** Fondo del icono y del manifiesto (background_color en lib/manifest.ts). */
const SPLASH_BACKGROUND = "#020617";

/** Fundido de salida (duration-300). */
const FADE_MS = 300;

export function SplashScreen() {
    const [isVisible, setIsVisible] = useState(true);
    const [shouldRender, setShouldRender] = useState(true);

    useEffect(() => {
        // Ya se vio en esta sesión (el script del layout lo ha ocultado): se quita sin esperar.
        const root = document.documentElement;
        let seen = root.dataset.splashSeen === '1';
        // El script del layout apunta, antes de pintar, la hora a la que empezó. Si la página se
        // recargó a media animación, solo queda lo que faltaba; si llega tarde, aún se ve el final.
        let elapsed = 0;
        try {
            const value = sessionStorage.getItem(SPLASH_KEY);
            if (value === SPLASH_SEEN) seen = true;
            else if (value) elapsed = Math.max(0, Date.now() - Number(value)) || 0;
        } catch {
            // Sin sessionStorage (modo privado estricto): se muestra cada vez.
        }
        if (seen) {
            const timer = setTimeout(() => {
                setShouldRender(false);
                markSplashDone();
            }, 0);
            return () => clearTimeout(timer);
        }

        // Mientras se ve, el CSS impide el scroll (html sin data-splash-seen, en globals.css).
        let fadeTimer: ReturnType<typeof setTimeout> | undefined;
        const timer = setTimeout(() => {
            setIsVisible(false);
            // Se quita del DOM al acabar la transición
            fadeTimer = setTimeout(() => {
                // Ya visto: si se vuelve a montar (cambio de idioma), el CSS lo oculta al instante.
                root.dataset.splashSeen = '1';
                try {
                    sessionStorage.setItem(SPLASH_KEY, SPLASH_SEEN);
                } catch {
                    // Sin sessionStorage no se recuerda.
                }
                setShouldRender(false);
                markSplashDone();
            }, FADE_MS);
        }, Math.max(SPLASH_MS - elapsed, SPLASH_MIN_HOLD_MS));

        return () => {
            clearTimeout(timer);
            clearTimeout(fadeTimer);
        };
    }, []);

    if (!shouldRender) return null;

    // Mismo fondo y mismo logo que la pantalla que pinta el móvil al abrir la app instalada
    // (background_color e icono del manifiesto): así parecen una sola pantalla. Por eso el fondo
    // es fijo, sea cual sea el tema, y el logo está entero desde el principio (si se dibujara
    // desde cero, desaparecería y volvería a salir). Un destello recorre la línea, como en un
    // monitor, y el logo late al pasar por el pico; después sube el nombre y «ai» llega detrás.
    // Al salir, todo crece un poco mientras se funde.
    // Centrados con 50lvh y no con 50 %: mientras arranca, el móvil cambia el alto visible (barras
    // del sistema) y con un porcentaje el logo daría un salto.
    // Los retrasos suman --splash-offset: tras una recarga a media animación, sigue por donde iba.
    return (
        <div
            data-testid="splash"
            data-splash
            style={{ backgroundColor: SPLASH_BACKGROUND }}
            className={`[html[data-splash-seen]_&]:hidden fixed inset-0 z-[101] transition-opacity duration-300 ease-in ${isVisible ? "opacity-100" : "opacity-0 pointer-events-none"
                }`}
        >
            <style>
                {`
          .splash-pulse {
            stroke: #e0f2fe;
            stroke-dasharray: 14 200;
            stroke-dashoffset: 14;
            opacity: 0;
            filter: drop-shadow(0 0 1.2px #7dd3fc) drop-shadow(0 0 2.5px #38bdf8);
            animation: splash-travel 0.95s cubic-bezier(0.45, 0, 0.55, 1) calc(0.05s + var(--splash-offset, 0ms)) both;
          }
          @keyframes splash-travel {
            0% { stroke-dashoffset: 14; opacity: 0; }
            10%, 85% { opacity: 1; }
            100% { stroke-dashoffset: -100; opacity: 0; }
          }
          .splash-beat {
            transform-box: view-box;
            transform-origin: center;
            animation: splash-beat 0.38s cubic-bezier(0.3, 0, 0.3, 1) calc(0.62s + var(--splash-offset, 0ms)) both;
          }
          @keyframes splash-beat {
            0%, 100% { transform: scale(1); }
            40% { transform: scale(1.07); }
          }
          .splash-vital {
            animation: splash-rise 0.5s cubic-bezier(0.16, 1, 0.3, 1) calc(0.9s + var(--splash-offset, 0ms)) both;
          }
          @keyframes splash-rise {
            from { opacity: 0; transform: translateY(10px); filter: blur(4px); }
            to { opacity: 1; transform: none; filter: none; }
          }
          .splash-ai {
            animation: splash-pop 0.45s cubic-bezier(0.34, 1.56, 0.64, 1) calc(1.02s + var(--splash-offset, 0ms)) both;
          }
          @keyframes splash-pop {
            from { opacity: 0; transform: translateY(6px) scale(0.8); }
            to { opacity: 1; transform: none; }
          }
          @media (prefers-reduced-motion: reduce) {
            .splash-pulse { display: none; }
            .splash-beat, .splash-vital, .splash-ai { animation: none; }
          }
        `}
            </style>
            <div className={`absolute inset-0 transition-transform duration-300 ease-in ${isVisible ? "" : "scale-[1.06]"}`}>
                <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="absolute left-1/2 top-[50lvh] h-32 w-32 -translate-x-1/2 -translate-y-1/2 overflow-visible"
                >
                    <defs>
                        <linearGradient id="health-gradient-splash" x1="0%" y1="0%" x2="100%" y2="0%">
                            <stop offset="0%" stopColor="var(--logo-from)" />
                            <stop offset="100%" stopColor="var(--logo-to)" />
                        </linearGradient>
                    </defs>
                    <g className="splash-beat">
                        <path d="M2 12h3l2-3 3 10 4-14 3 7h5" stroke="url(#health-gradient-splash)" />
                        <path className="splash-pulse" pathLength={100} d="M2 12h3l2-3 3 10 4-14 3 7h5" />
                    </g>
                </svg>

                <h1 className="absolute left-1/2 top-[50lvh] mt-20 flex -translate-x-1/2 items-center text-4xl font-black tracking-tighter md:text-5xl">
                    <span className="splash-vital bg-gradient-to-r from-logo-from to-logo-to bg-clip-text text-transparent">
                        Vital
                    </span>
                    <span className="splash-ai ml-1 px-3 rounded bg-logo-to text-logo-ink text-xl md:text-2xl font-bold inline-flex items-center justify-center pb-1.5 pt-1.5 pl-2 leading-none">
                        ai
                    </span>
                </h1>
            </div>
        </div>
    );
}

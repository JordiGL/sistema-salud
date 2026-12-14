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
    // desde cero, desaparecería y volvería a salir). Una chispa recorre la línea, como en un
    // monitor, y el logo late al pasar por el pico; después sube el nombre y «ai» llega detrás.
    // Al salir, todo crece un poco mientras se funde.
    // Todo se anima solo con transform y opacity, sobre capas: así lo mueve la tarjeta gráfica y
    // no se entrecorta mientras el móvil carga la página (con el trazo, filtros o desenfoques sí).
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
            <style>{SPLASH_CSS}</style>
            <div className={`absolute inset-0 transition-transform duration-300 ease-in ${isVisible ? "" : "scale-[1.06]"}`}>
                <div className="absolute left-1/2 top-[50lvh] h-32 w-32 -translate-x-1/2 -translate-y-1/2">
                    <div className="splash-beat absolute inset-0">
                        <svg
                            aria-hidden="true"
                            viewBox="0 0 24 24"
                            fill="none"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="absolute inset-0 h-full w-full overflow-visible"
                        >
                            <defs>
                                <linearGradient id="health-gradient-splash" x1="0%" y1="0%" x2="100%" y2="0%">
                                    <stop offset="0%" stopColor="var(--logo-from)" />
                                    <stop offset="100%" stopColor="var(--logo-to)" />
                                </linearGradient>
                            </defs>
                            <path d={LOGO_PATH} stroke="url(#health-gradient-splash)" />
                        </svg>
                        {/* Halo alrededor de la chispa. */}
                        <span aria-hidden className="splash-glow" />
                        {/* La chispa, recortada con la forma de la línea: solo se ilumina el trazo. */}
                        <span aria-hidden className="absolute inset-0" style={LOGO_MASK}>
                            <span className="splash-spark" />
                        </span>
                    </div>
                </div>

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

const LOGO_PATH = "M2 12h3l2-3 3 10 4-14 3 7h5";

/** La línea del logo como máscara (mismo trazo que el SVG). */
const MASK_URL = `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><path d='${LOGO_PATH}' fill='none' stroke='white' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'/></svg>`,
)}")`;
const LOGO_MASK: React.CSSProperties = {
    WebkitMaskImage: MASK_URL,
    maskImage: MASK_URL,
    WebkitMaskSize: "100% 100%",
    maskSize: "100% 100%",
};

/**
 * Recorrido de la chispa: los vértices de la línea (en px, el logo mide 128 = 24 unidades), en el
 * momento que les toca yendo siempre a la misma velocidad (% de la longitud del trazo).
 */
const TRAVEL = [
    [0, 10.67, 64],
    [6.78, 26.67, 64],
    [14.94, 37.33, 48],
    [38.55, 53.33, 101.33],
    [71.47, 74.67, 26.67],
    [88.69, 90.67, 64],
    [100, 117.33, 64],
]
    .map(([at, x, y]) => `${at}% { transform: translate(${x}px, ${y}px); }`)
    .join("\n");

const SPLASH_CSS = `
  .splash-spark, .splash-glow {
    position: absolute;
    left: 0;
    top: 0;
    border-radius: 9999px;
    opacity: 0;
    will-change: transform, opacity;
    animation:
      splash-travel 0.95s linear calc(0.05s + var(--splash-offset, 0ms)) both,
      splash-flash 0.95s linear calc(0.05s + var(--splash-offset, 0ms)) both;
  }
  .splash-spark {
    width: 32px;
    height: 32px;
    margin: -16px 0 0 -16px;
    background: radial-gradient(circle, #f0f9ff 0%, #e0f2fe 30%, rgba(125, 211, 252, 0.8) 50%, transparent 72%);
  }
  .splash-glow {
    width: 56px;
    height: 56px;
    margin: -28px 0 0 -28px;
    background: radial-gradient(circle, rgba(56, 189, 248, 0.45) 0%, rgba(56, 189, 248, 0.15) 40%, transparent 70%);
  }
  @keyframes splash-travel {
    ${TRAVEL}
  }
  @keyframes splash-flash {
    0% { opacity: 0; }
    10%, 85% { opacity: 1; }
    100% { opacity: 0; }
  }
  .splash-beat {
    will-change: transform;
    animation: splash-beat 0.38s cubic-bezier(0.3, 0, 0.3, 1) calc(0.62s + var(--splash-offset, 0ms)) both;
  }
  @keyframes splash-beat {
    0%, 100% { transform: scale(1); }
    40% { transform: scale(1.07); }
  }
  .splash-vital {
    will-change: transform, opacity;
    animation: splash-rise 0.5s cubic-bezier(0.16, 1, 0.3, 1) calc(0.9s + var(--splash-offset, 0ms)) both;
  }
  @keyframes splash-rise {
    from { opacity: 0; transform: translateY(10px); }
    to { opacity: 1; transform: none; }
  }
  .splash-ai {
    will-change: transform, opacity;
    animation: splash-pop 0.45s cubic-bezier(0.34, 1.56, 0.64, 1) calc(1.02s + var(--splash-offset, 0ms)) both;
  }
  @keyframes splash-pop {
    from { opacity: 0; transform: translateY(6px) scale(0.8); }
    to { opacity: 1; transform: none; }
  }
  @media (prefers-reduced-motion: reduce) {
    .splash-spark, .splash-glow { display: none; }
    .splash-beat, .splash-vital, .splash-ai { animation: none; }
  }
`;

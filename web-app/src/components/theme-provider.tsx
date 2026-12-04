"use client";

import { createContext, useState, useEffect, useContext, useSyncExternalStore } from "react";
import Cookies from "js-cookie";
import { SYSTEM_DARK_QUERY, THEME_COLORS, type Theme, type ThemePreference } from "@/config/theme";
import { DEFAULT_BACKGROUND, type Background } from "@/config/background";
import { DEFAULT_ACCENT, type Accent } from "@/config/accent";
import { DEFAULT_TONE, toTone, type Tone } from "@/config/tone";

type ThemeContextType = {
    /** El tema que se ve. */
    theme: Theme;
    /** Lo elegido: un tema fijo o el del dispositivo. */
    preference: ThemePreference;
    setTheme: (preference: ThemePreference) => void;
    background: Background;
    setBackground: (background: Background) => void;
    accent: Accent;
    setAccent: (accent: Accent) => void;
    tone: Tone;
    setTone: (tone: Tone) => void;
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const systemIsDark = () => window.matchMedia?.(SYSTEM_DARK_QUERY).matches ?? false;

const subscribeToSystem = (onChange: () => void) => {
    const query = window.matchMedia?.(SYSTEM_DARK_QUERY);
    query?.addEventListener("change", onChange);
    return () => query?.removeEventListener("change", onChange);
};

const resolveTheme = (preference: ThemePreference): Theme =>
    preference === "system" ? (systemIsDark() ? "dark" : "light") : preference;

function paintTheme(theme: Theme) {
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(theme);
    root.style.colorScheme = theme;
    // Barra del sistema (las etiquetas las pone el servidor; aquí se actualizan).
    document
        .querySelectorAll('meta[name="theme-color"]')
        .forEach((meta) => meta.setAttribute("content", THEME_COLORS[toTone(root.dataset.tone)][theme]));
}

export function ThemeProvider({
    children,
    defaultTheme = "system",
    defaultBackground = DEFAULT_BACKGROUND,
    defaultAccent = DEFAULT_ACCENT,
    defaultTone = DEFAULT_TONE
}: {
    children: React.ReactNode;
    defaultTheme?: ThemePreference;
    defaultBackground?: Background;
    defaultAccent?: Accent;
    defaultTone?: Tone;
}) {
    const [preference, setPreference] = useState<ThemePreference>(defaultTheme);
    // En el servidor no se sabe el tema del dispositivo: se da por claro hasta montar.
    const systemDark = useSyncExternalStore(subscribeToSystem, systemIsDark, () => false);
    const theme: Theme = preference === "system" ? (systemDark ? "dark" : "light") : preference;

    const [background, setBackground] = useState<Background>(defaultBackground);

    const handleSetBackground = (newBackground: Background) => {
        Cookies.set("background", newBackground, { expires: 365 });
        document.documentElement.dataset.background = newBackground;
        setBackground(newBackground);
    };

    const [accent, setAccent] = useState<Accent>(defaultAccent);

    const handleSetAccent = (newAccent: Accent) => {
        Cookies.set("accent", newAccent, { expires: 365 });
        document.documentElement.dataset.accent = newAccent;
        setAccent(newAccent);
    };

    const [tone, setTone] = useState<Tone>(defaultTone);

    const handleSetTone = (newTone: Tone) => {
        Cookies.set("tone", newTone, { expires: 365 });
        document.documentElement.dataset.tone = newTone;
        // La barra del sistema usa el color de las tarjetas, que cambia con el tono.
        paintTheme(resolveTheme(preference));
        setTone(newTone);
    };

    // Pinta el tema al montar y cuando cambia el del dispositivo en modo automático.
    // Se vuelve a consultar aquí: en la primera pasada `systemDark` aún no es el real.
    useEffect(() => {
        paintTheme(resolveTheme(preference));
    }, [preference, systemDark]);

    const handleSetTheme = (newPreference: ThemePreference) => {
        Cookies.set("theme", newPreference, { expires: 365 });

        const apply = () => {
            // Sin transiciones durante el cambio: si no, cada elemento cambia de color a su
            // ritmo (150–700 ms) y durante un momento se mezclan colores de los dos temas.
            const style = document.createElement("style");
            style.textContent = "*,*::before,*::after{transition:none!important}";
            document.head.appendChild(style);

            paintTheme(resolveTheme(newPreference));
            setPreference(newPreference);

            // Fuerza que se apliquen los estilos antes de reactivar las transiciones.
            void window.getComputedStyle(document.body).opacity;
            requestAnimationFrame(() => style.remove());
        };

        // Si el navegador lo admite, fundido suave de toda la página a la vez.
        if (document.startViewTransition && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            document.startViewTransition(apply);
        } else {
            apply();
        }
    };

    return (
        <ThemeContext.Provider value={{ theme, preference, setTheme: handleSetTheme, background, setBackground: handleSetBackground, accent, setAccent: handleSetAccent, tone, setTone: handleSetTone }}>
            {children}
        </ThemeContext.Provider>
    );
}

export function useTheme() {
    const context = useContext(ThemeContext);
    if (!context) {
        throw new Error("useTheme must be used within a ThemeProvider");
    }
    return context;
}

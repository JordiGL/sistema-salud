"use client";

import { createContext, useState, useEffect, useContext } from "react";
import Cookies from "js-cookie";
import { THEME_COLORS } from "@/config/theme";
import { DEFAULT_BACKGROUND, type Background } from "@/config/background";

type Theme = "light" | "dark";

type ThemeContextType = {
    theme: Theme;
    setTheme: (theme: Theme) => void;
    background: Background;
    setBackground: (background: Background) => void;
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({
    children,
    defaultTheme,
    defaultBackground = DEFAULT_BACKGROUND
}: {
    children: React.ReactNode;
    defaultTheme?: string;
    defaultBackground?: Background;
}) {
    // En el cliente manda la cookie; si no hay, el tema que pasa el servidor
    // En el servidor Cookies.get() es undefined y se usa defaultTheme (leído de la cookie en el servidor)
    const [theme, setTheme] = useState<Theme>(
        (defaultTheme as Theme) || "light"
    );

    const [background, setBackground] = useState<Background>(defaultBackground);

    const handleSetBackground = (newBackground: Background) => {
        Cookies.set("background", newBackground, { expires: 365 });
        document.documentElement.dataset.background = newBackground;
        setBackground(newBackground);
    };

    useEffect(() => {
        const root = document.documentElement;
        // Asegura la clase del tema al montar (por si la hidratación no la puso)
        root.classList.remove("light", "dark");
        root.classList.add(theme);
        root.style.colorScheme = theme;
        // Barra del sistema (la etiqueta la pone el servidor; aquí se actualiza al cambiar).
        document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLORS[theme]);

        // Crea la cookie si falta
        if (!Cookies.get("theme")) {
            Cookies.set("theme", theme, { expires: 365 });
        }
    }, [theme]);

    const handleSetTheme = (newTheme: Theme) => {
        Cookies.set("theme", newTheme, { expires: 365 });

        const apply = () => {
            // Sin transiciones durante el cambio: si no, cada elemento cambia de color a su
            // ritmo (150–700 ms) y durante un momento se mezclan colores de los dos temas.
            const style = document.createElement("style");
            style.textContent = "*,*::before,*::after{transition:none!important}";
            document.head.appendChild(style);

            const root = document.documentElement;
            root.classList.remove("light", "dark");
            root.classList.add(newTheme);
            root.style.colorScheme = newTheme;
            setTheme(newTheme);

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
        <ThemeContext.Provider value={{ theme, setTheme: handleSetTheme, background, setBackground: handleSetBackground }}>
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

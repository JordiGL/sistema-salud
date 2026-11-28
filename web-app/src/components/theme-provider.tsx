"use client";

import { createContext, useState, useEffect, useContext } from "react";
import Cookies from "js-cookie";

type Theme = "light" | "dark";

type ThemeContextType = {
    theme: Theme;
    setTheme: (theme: Theme) => void;
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({
    children,
    defaultTheme
}: {
    children: React.ReactNode;
    defaultTheme?: string;
}) {
    // En el cliente manda la cookie; si no hay, el tema que pasa el servidor
    // En el servidor Cookies.get() es undefined y se usa defaultTheme (leído de la cookie en el servidor)
    const [theme, setTheme] = useState<Theme>(
        (defaultTheme as Theme) || "light"
    );

    useEffect(() => {
        const root = document.documentElement;
        // Asegura la clase del tema al montar (por si la hidratación no la puso)
        root.classList.remove("light", "dark");
        root.classList.add(theme);
        root.style.colorScheme = theme;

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
        <ThemeContext.Provider value={{ theme, setTheme: handleSetTheme }}>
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

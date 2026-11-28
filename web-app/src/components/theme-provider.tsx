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
        setTheme(newTheme);
        Cookies.set("theme", newTheme, { expires: 365 });

        const root = document.documentElement;
        root.classList.remove("light", "dark");
        root.classList.add(newTheme);
        root.style.colorScheme = newTheme;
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

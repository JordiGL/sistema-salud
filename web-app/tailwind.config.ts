import tailwindcssAnimate from "tailwindcss-animate";
import type { Config } from "tailwindcss"

const config = {
    darkMode: "class",
    content: [
        './src/pages/**/*.{ts,tsx}',
        './src/components/**/*.{ts,tsx}',
        './src/app/**/*.{ts,tsx}',
        './src/**/*.{ts,tsx}',
    ],
    prefix: "",
    theme: {
        container: {
            center: true,
            padding: "2rem",
            screens: {
                "2xl": "1400px",
            },
        },
        extend: {
            colors: {
                border: "var(--border)",
                input: "var(--input)",
                ring: "var(--ring)",
                background: "var(--background)",
                foreground: "var(--foreground)",
                // `hover`: más oscuro, porque aclarado el texto blanco no llega al contraste.
                primary: {
                    DEFAULT: "var(--primary)",
                    hover: "color-mix(in srgb, var(--primary) 88%, black)",
                    foreground: "var(--primary-foreground)",
                },
                secondary: {
                    DEFAULT: "var(--secondary)",
                    foreground: "var(--secondary-foreground)",
                },
                destructive: {
                    DEFAULT: "var(--destructive)",
                    hover: "color-mix(in srgb, var(--destructive) 88%, black)",
                    foreground: "var(--destructive-foreground)",
                },
                muted: {
                    DEFAULT: "var(--muted)",
                    strong: "var(--muted-strong)",
                    foreground: "var(--muted-foreground)",
                },
                accent: {
                    DEFAULT: "var(--accent)",
                    foreground: "var(--accent-foreground)",
                },
                popover: {
                    DEFAULT: "var(--popover)",
                    foreground: "var(--popover-foreground)",
                },
                card: {
                    DEFAULT: "var(--card)",
                    foreground: "var(--card-foreground)",
                },
                logo: {
                    from: "var(--logo-from)",
                    to: "var(--logo-to)",
                    ink: "var(--logo-ink)",
                },
                vital: {
                    ai: "var(--vital-ai)",
                },
                chart: {
                    systolic: "var(--chart-systolic)",
                    diastolic: "var(--chart-diastolic)",
                    metric: "var(--chart-metric)",
                },
                hover: "var(--hover)",
                metric: {
                    stable: "var(--metric-stable)",
                    warning: "var(--metric-warning)",
                    alert: "var(--metric-alert)",
                },
                event: {
                    DEFAULT: "var(--chart-event)",
                },

                // Botón Guardar
                save: {
                    DEFAULT: "var(--btn-save)",
                    hover: "color-mix(in srgb, var(--btn-save) 88%, black)",
                    foreground: "var(--btn-save-foreground)",
                },
                segment: "var(--segment)",
            },
            borderRadius: {
                lg: "var(--radius)",
                md: "calc(var(--radius) - 2px)",
                sm: "calc(var(--radius) - 4px)",
            },
            keyframes: {
                "accordion-down": {
                    from: { height: "0" },
                    to: { height: "var(--radix-accordion-content-height)" },
                },
                "accordion-up": {
                    from: { height: "var(--radix-accordion-content-height)" },
                    to: { height: "0" },
                },
            },
            animation: {
                "accordion-down": "accordion-down 0.2s ease-out",
                "accordion-up": "accordion-up 0.2s ease-out",
            },
        },
    },
    plugins: [tailwindcssAnimate],
} satisfies Config

export default config

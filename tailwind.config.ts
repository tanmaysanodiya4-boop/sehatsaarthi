import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";
import { themeColors, themeVariables } from "./theme.palette";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      ...themeColors,
      colors: {
        brand: {
          50: "rgb(var(--brand-50) / <alpha-value>)",
          100: "rgb(var(--brand-100) / <alpha-value>)",
          200: "rgb(var(--brand-200) / <alpha-value>)",
          300: "rgb(var(--brand-300) / <alpha-value>)",
          400: "rgb(var(--brand-400) / <alpha-value>)",
          500: "rgb(var(--brand-500) / <alpha-value>)",
          600: "rgb(var(--brand-600) / <alpha-value>)",
          700: "rgb(var(--brand-700) / <alpha-value>)",
          800: "rgb(var(--brand-800) / <alpha-value>)",
          900: "rgb(var(--brand-900) / <alpha-value>)",
          950: "rgb(var(--brand-950) / <alpha-value>)",
          DEFAULT: "rgb(var(--brand-700) / <alpha-value>)",
          dark: "rgb(var(--brand-800) / <alpha-value>)",
          light: "rgb(var(--brand-100) / <alpha-value>)",
          surface: "rgb(var(--brand-50) / <alpha-value>)",
        },
        night: {
          DEFAULT: "rgb(var(--night) / <alpha-value>)",
          soft: "rgb(var(--night-soft) / <alpha-value>)",
        },
        cream: "rgb(var(--cream) / <alpha-value>)",
        marigold: "rgb(var(--marigold) / <alpha-value>)",
      },
      keyframes: {
        "page-in": {
          "0%": { opacity: "0", transform: "translateY(6px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "page-in": "page-in 260ms cubic-bezier(0.2, 0.8, 0.2, 1) backwards",
      },
      maxWidth: {
        shell: "1440px",
      },
      // Comfortable reading sizes. Nothing on the site is smaller than 12px.
      fontSize: {
        "2xs": ["0.75rem", { lineHeight: "1.15rem" }],
        xs: ["0.8125rem", { lineHeight: "1.3rem" }],
        sm: ["0.9375rem", { lineHeight: "1.5rem" }],
      },
      fontFamily: {
        display: ["var(--font-display)", "var(--font-devanagari)", "Georgia", "serif"],
        sans: [
          "var(--font-sans)",
          "var(--font-devanagari)",
          "system-ui",
          "sans-serif",
        ],
      },
    },
  },
  plugins: [plugin(({ addBase }) => addBase(themeVariables))],
};

export default config;

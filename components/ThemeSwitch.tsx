"use client";

import { Moon, Sun } from "lucide-react";
import { setTheme, useTheme } from "@/lib/theme";

/** Light / dark choice shown in the side menu. */
export function ThemeSwitch({ lang }: { lang: "en" | "hi" }) {
  const theme = useTheme();
  const hi = lang === "hi";
  const options = [
    { id: "light" as const, icon: Sun, label: hi ? "लाइट" : "Light" },
    { id: "dark" as const, icon: Moon, label: hi ? "डार्क" : "Dark" },
  ];
  return (
    <div
      role="group"
      aria-label={hi ? "लाइट या डार्क मोड" : "Light or dark mode"}
      className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-1"
    >
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={theme === o.id}
          onClick={() => setTheme(o.id)}
          className={`inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg text-xs font-bold ${
            theme === o.id ? "bg-brand-500 text-slate-950" : "text-brand-100 hover:bg-white/10"
          }`}
        >
          <o.icon className="h-4 w-4" aria-hidden />
          {o.label}
        </button>
      ))}
    </div>
  );
}

"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

type Theme = "light" | "dark" | "system";
type ThemeContextValue = { theme: Theme; resolved: "light" | "dark"; setTheme: (theme: Theme) => void };

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Default to dark for first-time visitors; "system" stays available via the toggle.
  const [theme, setThemeState] = useState<Theme>("dark");
  const [resolved, setResolved] = useState<"light" | "dark">("dark");

  useEffect(() => {
    const saved = localStorage.getItem("ori-theme") as Theme | null;
    if (saved && ["light", "dark", "system"].includes(saved)) setThemeState(saved);
  }, []);

  useEffect(() => {
    fetch("/api/v1/settings?public=true").then((response) => response.ok ? response.json() : null).then((body) => {
      const color = body?.data?.themeColor;
      if (/^#[0-9a-f]{6}$/i.test(color || "")) {
        const value = color.slice(1);
        document.documentElement.style.setProperty("--primary", `${parseInt(value.slice(0, 2), 16)} ${parseInt(value.slice(2, 4), 16)} ${parseInt(value.slice(4, 6), 16)}`);
      }
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const value = theme === "system" ? (media.matches ? "dark" : "light") : theme;
      setResolved(value);
      document.documentElement.dataset.theme = value;
      document.documentElement.classList.toggle("dark", value === "dark");
      document.documentElement.style.colorScheme = value;
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme]);

  const setTheme = useCallback((value: Theme) => {
    setThemeState(value);
    localStorage.setItem("ori-theme", value);
  }, []);

  return <ThemeContext.Provider value={useMemo(() => ({ theme, resolved, setTheme }), [theme, resolved, setTheme])}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used inside ThemeProvider");
  return context;
}

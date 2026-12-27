"use client";
import { Moon, Sun, Coffee } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";
import { IconButton } from "./ui";

export const THEMES = ["light", "sepia", "dark"] as const;
export type Theme = (typeof THEMES)[number];
const NAMES: Record<Theme, string> = { light: "claro", sepia: "sepia", dark: "oscuro" };

// Un único almacén: el botón y la paleta de comandos ven siempre el mismo tema.
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
function current(): Theme {
  const saved = localStorage.getItem("arc:theme") as Theme | null;
  if (saved && THEMES.includes(saved)) return saved;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, current, () => "light" as Theme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  const cycle = () => {
    localStorage.setItem("arc:theme", THEMES[(THEMES.indexOf(current()) + 1) % THEMES.length]!);
    listeners.forEach((fn) => fn());
  };
  return { theme, cycle };
}

export function ThemeButton() {
  const { theme, cycle } = useTheme();
  const Icon = theme === "light" ? Sun : theme === "sepia" ? Coffee : Moon;
  return <IconButton label={`Tema ${NAMES[theme]}. Cambiar tema`} onClick={cycle}><Icon size={16} /></IconButton>;
}

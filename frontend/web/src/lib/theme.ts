import { useMemo, useSyncExternalStore } from "react";
import type { ThemeMode } from "@cohivra/shared";

export interface Theme { mode: ThemeMode }
const KEY = "cohivra.theme";
const EVENT = "cohivra-theme";

function parse(raw: string): Theme {
  try {
    const saved = JSON.parse(raw || "{}") as Partial<Theme>;
    const mode = saved.mode === "system" || saved.mode === "dark" ? saved.mode : "light";
    return { mode };
  } catch {
    return { mode: "light" };
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => { window.removeEventListener(EVENT, onChange); window.removeEventListener("storage", onChange); };
}

function apply({ mode }: Theme) {
  const root = document.documentElement;
  if (mode === "system") delete root.dataset.theme;
  else root.dataset.theme = mode;
}

export function initializeTheme() {
  apply(parse(window.localStorage.getItem(KEY) ?? ""));
}

export function useTheme(): [Theme, (next: Partial<Theme>) => void] {
  const raw = useSyncExternalStore(subscribe, () => window.localStorage.getItem(KEY) ?? "", () => "");
  const theme = useMemo(() => parse(raw), [raw]);
  return [theme, (next) => {
    const value = { ...theme, ...next };
    window.localStorage.setItem(KEY, JSON.stringify({ ...value, version: 2 }));
    apply(value);
    window.dispatchEvent(new Event(EVENT));
  }];
}

import { useMemo, useSyncExternalStore } from "react";
import { ACCENTS, type AccentName, type ThemeMode } from "@cohivra/shared";

export interface Theme { mode: ThemeMode; accent: AccentName | "mono" }
const KEY = "cohivra.theme";
const EVENT = "cohivra-theme";

function parse(raw: string): Theme {
  try {
    const saved = JSON.parse(raw || "{}") as Partial<Theme> & {version?: number};
    return { mode: saved.mode === "system" || saved.mode === "dark" ? saved.mode : "light", accent: saved.accent && (saved.accent !== "green" || saved.version === 2) && saved.accent in ACCENTS ? saved.accent : "mono" };
  } catch {
    return { mode: "light", accent: "mono" };
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => { window.removeEventListener(EVENT, onChange); window.removeEventListener("storage", onChange); };
}

function apply({ mode, accent }: Theme) {
  const root = document.documentElement;
  if (mode === "system") delete root.dataset.theme;
  else root.dataset.theme = mode;
  root.dataset.accent = accent;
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

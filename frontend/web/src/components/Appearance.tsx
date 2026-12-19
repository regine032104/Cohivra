import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/lib/theme";

export function SceneArt() {
  return <div className="scene-art" aria-hidden="true"><span /><span /></div>;
}

export function ThemeToggle() {
  const [theme, setTheme] = useTheme();
  function toggle() {
    const dark = theme.mode === "dark" || (theme.mode === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    setTheme({ mode: dark ? "light" : "dark" });
  }
  return <button className="theme-toggle pressable" type="button" aria-label="Toggle dark mode" title="Toggle dark mode" onClick={toggle}>
    <Moon aria-hidden="true" /><Sun aria-hidden="true" />
  </button>;
}

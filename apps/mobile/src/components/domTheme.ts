import { cssVariables, type AccentName, type Scheme } from '@cohivra/shared';
import { fieldFill, insetFill, mobileColors } from '../lib/palette';
import { useEffect } from 'react';

const PAGE = `html,body,#root{height:100%;margin:0}body{background:var(--c-canvas);color:var(--c-ink);font-family:system-ui,sans-serif;-webkit-tap-highlight-color:transparent}
*{box-sizing:border-box}.ce-root{height:100vh;height:100dvh;border-radius:0}.ce-head,.ce-toolbar{border-radius:0}`;

/** Gives the web view the same colors as the rest of the app. */
export function useDomTheme(scheme: Scheme, accent: AccentName) {
  useEffect(() => {
    const style = document.createElement('style');
    const colors = mobileColors(scheme, accent);
    const vars = Object.entries({...colors, fieldFill: fieldFill(colors), insetFill: insetFill(colors)}).map(([name, color]) =>
      '--c-' + name.replace(/[A-Z]/g, m => '-' + m.toLowerCase()) + ':' + color).join(';');
    style.textContent = cssVariables() + PAGE + ':root:root:root{color-scheme:' + scheme + ';' + vars + '}';
    document.head.append(style);
    return () => style.remove();
  }, [scheme, accent]);
  useEffect(() => {
    document.documentElement.dataset.theme = scheme;
    document.documentElement.dataset.accent = accent;
  }, [scheme, accent]);
}

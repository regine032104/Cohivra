/** Cohivra design tokens: the single source of truth for web and mobile. */
export const brand = { charcoal: '#1C1E1D', onCharcoal: '#FFFFFF', caption: '#DEE3E0', orange: '#EA6918' } as const;

export const palette = {
  light: {
    canvas: '#F3F4F2', surface: '#FFFFFF', sunken: '#ECEDEA', raised: '#FFFFFF', ink: '#191C1B', muted: '#59615E', line: '#DFE3E0',
    accent: '#006342', accentInk: '#FFFFFF', accentSoft: '#DCF2E7', signal: '#984000', signalSoft: '#FFEAD9',
    danger: '#B3261E', dangerSoft: '#FBE7E5',
  },
  dark: {
    canvas: '#141716', surface: '#202422', sunken: '#2C322F', raised: '#37403B', ink: '#F0F7F0', muted: '#ACC9BF', line: '#404944',
    accent: '#6FCBB0', accentInk: '#06231B', accentSoft: '#173B3A', signal: '#EDB765', signalSoft: '#3C3020',
    danger: '#FF9C95', dangerSoft: '#45232C',
  },
} as const;

export type Scheme = keyof typeof palette;
export type ThemeMode = 'system' | Scheme;
interface Accent { accent: string; accentInk: string; accentSoft: string }
const accent = (label: string, light: [string, string], dark: [string, string, string]) =>
  ({ label, light: { accent: light[0], accentInk: '#FFFFFF', accentSoft: light[1] } as Accent, dark: { accent: dark[0], accentInk: dark[1], accentSoft: dark[2] } as Accent });
export const ACCENTS = {
  green: accent('Emerald', ['#006342', '#DCF2E7'], ['#6FCBB0', '#06231B', '#173B3A']),
  blue: accent('Blue', ['#0757C2', '#DFEAFC'], ['#8AB8FF', '#06214A', '#1E3263']),
  purple: accent('Purple', ['#6334BE', '#ECE4FB'], ['#C3A8FF', '#23104D', '#362B66']),
  pink: accent('Pink', ['#A81C59', '#FBE1EC'], ['#FF9AC4', '#4A0824', '#4D2547']),
  orange: accent('Orange', ['#9A4500', '#FCE9D9'], ['#FFB576', '#3D1C00', '#483226']),
  graphite: accent('Graphite', ['#343A48', '#E1E4EC'], ['#CBD1E2', '#171B26', '#363C55']),
} as const;
export type AccentName = keyof typeof ACCENTS;
export const themeColors = (scheme: Scheme, name: AccentName): Colors => ({ ...palette[scheme], ...ACCENTS[name][scheme] });

/** Solid label colors for board cells. Each pair keeps text at 4.5:1 or better, in light and dark. */
export const statusColors = {
  backlog: { bg: '#ECEDEA', ink: '#48504C' },
  todo: { bg: '#EEF1F0', ink: '#45544E' },
  in_progress: { bg: '#D8F0EC', ink: '#155F5B' },
  in_review: { bg: '#FFEAD9', ink: '#984000' },
  done: { bg: '#DCF2E7', ink: '#005237' },
} as const;
export const priorityColors = {
  low: { bg: '#ECEDEA', ink: '#48504C' },
  medium: { bg: '#EEF1F0', ink: '#45544E' },
  high: { bg: '#FFEAD9', ink: '#984000' },
  urgent: { bg: '#FCE4DF', ink: '#A5282F' },
} as const;
export const momColors = { missing: statusColors.backlog, draft: statusColors.in_progress, done: statusColors.done } as const;
/** Legacy group keys are supplied by the shared task and meeting grouping functions. */
export const groupColors = { blue: '#087354', purple: '#AB500E', green: '#4C695E', gray: '#656D69' } as const;
export type GroupColor = keyof typeof groupColors;

export type ColorName = keyof typeof palette.light;
export type Colors = Record<ColorName, string>;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 7, md: 11, lg: 16, hero: 22, pill: 999 } as const;
export const type = { caption: 13, body: 15, lead: 16, title: 17, display: 23 } as const;

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/**
 * CSS custom properties for the web, generated so the two apps cannot drift. The page follows the device unless
 * `data-theme` forces light or dark; `data-accent` picks the color.
 */
export function cssVariables(): string {
  const block = (colors: object) => Object.entries(colors).map(([k, v]) => `--c-${kebab(k)}:${v}`).join(';');
  const rules = (root: string, scheme: Scheme) => [
    `${root}{${block(palette[scheme])}}`,
    ...Object.entries(ACCENTS).map(([name, a]) => `${root}[data-accent=${name}]{${block(a[scheme])}}`),
  ].join('');
  return [
    ':root{' + Object.entries({ brand, radius, type }).flatMap(([name, values]) =>
      Object.entries(values).map(([key, value]) =>
        '--' + name + '-' + kebab(key) + ':' + (typeof value === 'number' ? value / 16 + 'rem' : value)
      )).join(';') + '}',
    rules(':root', 'light'),
    `@media (prefers-color-scheme:dark){${rules(':root:not([data-theme=light])', 'dark')}}`,
    rules(':root[data-theme=dark]', 'dark'),
    ':root[data-theme=dark]{color-scheme:dark}:root[data-theme=light]{color-scheme:light}',
  ].join('');
}

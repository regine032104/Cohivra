import { ACCENTS, type Colors, type Scheme, type AccentName } from '@cohivra/shared';

// Mirrors the website's workspace colors. Explicit accent choices still take precedence.
const ocean: Record<Scheme, Colors> = {
  light: {
    canvas: '#f4f8ff', surface: '#ffffff', raised: '#ffffff', sunken: '#eaf1fc',
    ink: '#091638', muted: '#455a7e', line: '#c5d5ed', danger: '#af1838', dangerSoft: '#ffe5ec',
    signal: '#3455a0', signalSoft: '#ebf0ff', accent: '#004fb9', accentInk: '#ffffff', accentSoft: '#e2eeff',
  },
  dark: {
    canvas: '#111d38', surface: '#1b2d4e', raised: '#283e63', sunken: '#142441',
    ink: '#f1f6ff', muted: '#c0d2f3', line: '#3d567b', danger: '#ff99aa', dangerSoft: '#432239',
    signal: '#a8c2ff', signalSoft: '#223967', accent: '#a9dbff', accentInk: '#071529', accentSoft: '#2c4875',
  },
};

export const mobileColors = (scheme: Scheme, accent: AccentName) =>
  accent === 'blue' ? ocean[scheme] : { ...ocean[scheme], ...ACCENTS[accent][scheme] };

export const action = ['#48b9ff', '#1267ed', '#1251d7', '#2636bc', '#837bff'] as const;
export const actionStops = [0, 0.29, 0.61, 0.9, 1] as const;
export const gauge = ['#2152e6', '#3f9aff'] as const;
export const backdrop = {
  dark: ['#102343', '#243f70', '#0c1932'],
  light: ['#e6edfb', '#f7faff', '#d8e4f9'],
} as const;

const priorities = {
  light: {
    urgent: { bg: '#ffe3e9', ink: '#a41d42' },
    high: { bg: '#ffefd1', ink: '#844700' },
    medium: { bg: '#dceaff', ink: '#1e519f' },
    low: { bg: '#e9eff6', ink: '#435b75' },
  },
  dark: {
    urgent: { bg: '#57293e', ink: '#ffb8c9' },
    high: { bg: '#513b24', ink: '#ffda94' },
    medium: { bg: '#203f72', ink: '#b5d7ff' },
    low: { bg: '#2b3d57', ink: '#cad9ec' },
  },
} as const;

// Keep the timeline's status accents separate from the higher contrast label text.
const statuses = {
  light: {
    backlog: { bg: '#edf1f7', ink: '#435b75', edge: ocean.light.muted },
    todo: { bg: '#ebf0ff', ink: '#3455a0', edge: '#3455a0' },
    in_progress: { bg: '#dceaff', ink: '#164ca9', edge: '#1653d6' },
    in_review: { bg: '#e6eaff', ink: '#39479e', edge: '#505fc3' },
    done: { bg: '#e0edfc', ink: '#275789', edge: '#376ba9' },
  },
  dark: {
    backlog: { bg: '#24344d', ink: '#cad9ec', edge: ocean.dark.muted },
    todo: { bg: '#223967', ink: '#c1d4ff', edge: '#a8c2ff' },
    in_progress: { bg: '#183d76', ink: '#b8d9ff', edge: '#599dff' },
    in_review: { bg: '#313e70', ink: '#d2d8ff', edge: '#a5afff' },
    done: { bg: '#203e63', ink: '#b9ddff', edge: '#83b8f1' },
  },
} as const;

const schemeOf = (c: Colors) => c.surface === ocean.dark.surface ? 'dark' : 'light';
export const workColors = (c: Colors) => statuses[schemeOf(c)];
export const priorityColors = (c: Colors) => priorities[schemeOf(c)];
export const glassLine = (c: Colors) => schemeOf(c) === 'dark' ? '#c3dbff38' : '#ffffffb3';
export const fieldFill = (c: Colors) => schemeOf(c) === 'dark' ? '#0a193a66' : '#ffffff80';
export const insetFill = (c: Colors) => schemeOf(c) === 'dark' ? '#06143145' : '#cedef650';
export const panelShadow = (c: Colors) => schemeOf(c) === 'dark'
  ? 'inset 0 1px 1px #ffffff0f, 0 6px 20px -10px #020c23a8'
  : 'inset 0 1px 1px #ffffff80, 0 6px 20px -10px #284d9e40';

export const glass = {
  dark: ['#3d60904d','#07163233','#07163233'],
  light: ['#ffffff8b','#ffffff30','#ffffff30'],
} as const;
export const header = {
  dark: ['#102240','#192f54','#1b3358'],
  light: ['#eff5ff','#e9f1ff','#e2edff'],
} as const;

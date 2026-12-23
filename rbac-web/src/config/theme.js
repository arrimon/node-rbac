/**
 * Central theme configuration.
 *
 * Change `primary`, `accent`, `defaultMode` or the surface tokens below and the
 * whole application (buttons, gradients, surfaces, text, borders, indicators)
 * follows automatically. Values are emitted as CSS variables by
 * `buildThemeCss()` and consumed through Tailwind tokens in `app/globals.css`.
 */

export const palettes = {
  violet: {
    50: '#f5f3ff',
    100: '#ede9fe',
    200: '#ddd6fe',
    300: '#c4b5fd',
    400: '#a78bfa',
    500: '#8b5cf6',
    600: '#7c3aed',
    700: '#6d28d9',
    800: '#5b21b6',
    900: '#4c1d95',
    950: '#2e1065',
  },
  cyan: {
    50: '#ecfeff',
    100: '#cffafe',
    200: '#a5f3fc',
    300: '#67e8f9',
    400: '#22d3ee',
    500: '#06b6d4',
    600: '#0891b2',
    700: '#0e7490',
    800: '#155e75',
    900: '#164e63',
    950: '#083344',
  },
  blue: {
    50: '#eff6ff',
    100: '#dbeafe',
    200: '#bfdbfe',
    300: '#93c5fd',
    400: '#60a5fa',
    500: '#3b82f6',
    600: '#2563eb',
    700: '#1d4ed8',
    800: '#1e40af',
    900: '#1e3a8a',
    950: '#172554',
  },
  indigo: {
    50: '#eef2ff',
    100: '#e0e7ff',
    200: '#c7d2fe',
    300: '#a5b4fc',
    400: '#818cf8',
    500: '#6366f1',
    600: '#4f46e5',
    700: '#4338ca',
    800: '#3730a3',
    900: '#312e81',
    950: '#1e1b4b',
  },
  teal: {
    50: '#f0fdfa',
    100: '#ccfbf1',
    200: '#99f6e4',
    300: '#5eead4',
    400: '#2dd4bf',
    500: '#14b8a6',
    600: '#0d9488',
    700: '#0f766e',
    800: '#115e59',
    900: '#134e4a',
    950: '#042f2e',
  },
  emerald: {
    50: '#ecfdf5',
    100: '#d1fae5',
    200: '#a7f3d0',
    300: '#6ee7b7',
    400: '#34d399',
    500: '#10b981',
    600: '#059669',
    700: '#047857',
    800: '#065f46',
    900: '#064e3b',
    950: '#022c22',
  },
  rose: {
    50: '#fff1f2',
    100: '#ffe4e6',
    200: '#fecdd3',
    300: '#fda4af',
    400: '#fb7185',
    500: '#f43f5e',
    600: '#e11d48',
    700: '#be123c',
    800: '#9f1239',
    900: '#881337',
    950: '#4c0519',
  },
  amber: {
    50: '#fffbeb',
    100: '#fef3c7',
    200: '#fde68a',
    300: '#fcd34d',
    400: '#fbbf24',
    500: '#f59e0b',
    600: '#d97706',
    700: '#b45309',
    800: '#92400e',
    900: '#78350f',
    950: '#451a03',
  },
  orange: {
    50: '#fff7ed',
    100: '#ffedd5',
    200: '#fed7aa',
    300: '#fdba74',
    400: '#fb923c',
    500: '#f97316',
    600: '#ea580c',
    700: '#c2410c',
    800: '#9a3412',
    900: '#7c2d12',
    950: '#431407',
  },
  fuchsia: {
    50: '#fdf4ff',
    100: '#fae8ff',
    200: '#f5d0fe',
    300: '#f0abfc',
    400: '#e879f9',
    500: '#d946ef',
    600: '#c026d3',
    700: '#a21caf',
    800: '#86198f',
    900: '#701a75',
    950: '#4a044e',
  },
};

export const THEME = {
  // 'dark' | 'light' — used when the visitor has no saved preference.
  defaultMode: 'dark',
  storageKey: 'rbac_theme_mode',

  // Brand colors: pick any palette above (e.g. palettes.blue / palettes.teal).
  primary: palettes.violet,
  accent: palettes.cyan,

  dark: {
    background: '#020617',
    foreground: '#f8fafc',
    surface: '#0b1220',
    card: 'rgba(255, 255, 255, 0.04)',
    card2: 'rgba(255, 255, 255, 0.02)',
    cardHover: 'rgba(255, 255, 255, 0.08)',
    input: 'rgba(255, 255, 255, 0.05)',
    line: 'rgba(255, 255, 255, 0.10)',
    lineSoft: 'rgba(255, 255, 255, 0.06)',
    lineStrong: 'rgba(255, 255, 255, 0.20)',
    muted: '#94a3b8',
    subtle: '#64748b',
    faint: '#475569',
    success: '#6ee7b7',
    danger: '#fda4af',
    warning: '#fcd34d',
  },

  light: {
    background: '#f1f5f9',
    foreground: '#0f172a',
    surface: '#ffffff',
    card: 'rgba(255, 255, 255, 0.78)',
    card2: 'rgba(15, 23, 42, 0.025)',
    cardHover: 'rgba(15, 23, 42, 0.06)',
    input: 'rgba(255, 255, 255, 0.85)',
    line: 'rgba(15, 23, 42, 0.10)',
    lineSoft: 'rgba(15, 23, 42, 0.06)',
    lineStrong: 'rgba(15, 23, 42, 0.20)',
    muted: '#475569',
    subtle: '#64748b',
    faint: '#94a3b8',
    success: '#047857',
    danger: '#be123c',
    warning: '#b45309',
  },
};

const VAR_MAP = {
  background: '--background',
  foreground: '--foreground',
  surface: '--surface',
  card: '--card',
  card2: '--card-2',
  cardHover: '--card-hover',
  input: '--input',
  line: '--line',
  lineSoft: '--line-soft',
  lineStrong: '--line-strong',
  muted: '--muted',
  subtle: '--subtle',
  faint: '--faint',
  success: '--success',
  danger: '--danger',
  warning: '--warning',
};

function varsFor(mode) {
  const colors = THEME[mode];
  const { primary, accent } = THEME;
  const vars = {};

  for (const [key, cssVar] of Object.entries(VAR_MAP)) {
    vars[cssVar] = colors[key];
  }

  vars['--primary'] = primary[600];
  vars['--primary-text'] = mode === 'dark' ? primary[300] : primary[700];
  vars['--accent'] = accent[500];
  vars['--accent-text'] = mode === 'dark' ? accent[300] : accent[700];
  vars['--on-primary'] = '#ffffff';

  // Keep legacy palette utilities aligned with the selected brand palettes.
  for (const [shade, hex] of Object.entries(primary)) vars[`--color-violet-${shade}`] = hex;
  for (const [shade, hex] of Object.entries(accent)) vars[`--color-cyan-${shade}`] = hex;

  return vars;
}

export function buildThemeCss() {
  return ['dark', 'light']
    .map((mode) => {
      const vars = varsFor(mode);
      const body = Object.entries(vars)
        .map(([name, value]) => `${name}:${value}`)
        .join(';');
      return `html[data-theme="${mode}"]{${body};color-scheme:${mode}}`;
    })
    .join('\n');
}

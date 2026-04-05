import config from './palette.json';

export type ThemeId = keyof typeof config.themes;

export interface ThemeConfig {
  name: string;
  colors: Record<string, string>;
  semantic: Record<string, string>;
  drawing: {
    defaultColor: string;
    penColors: { color: string; label: string }[];
  };
}

/** Get a theme by id */
export function getTheme(id: ThemeId): ThemeConfig {
  return config.themes[id] as ThemeConfig;
}

/** Resolve a color key within a theme */
export function resolve(theme: ThemeConfig, key: string): string {
  return theme.colors[key] ?? key;
}

/** Get all theme ids and names */
export function listThemes(): { id: ThemeId; name: string }[] {
  return Object.entries(config.themes).map(([id, t]) => ({
    id: id as ThemeId,
    name: (t as ThemeConfig).name,
  }));
}

/** Get resolved pen colors for a theme */
export function getPenColors(theme: ThemeConfig) {
  return theme.drawing.penColors.map((c) => ({
    value: resolve(theme, c.color),
    label: c.label,
  }));
}

/** Get resolved default color for a theme */
export function getDefaultColor(theme: ThemeConfig): string {
  return resolve(theme, theme.drawing.defaultColor);
}

/** Get resolved semantic colors for a theme */
export function getSemantic(theme: ThemeConfig): Record<string, string> {
  return Object.fromEntries(
    Object.entries(theme.semantic).map(([k, v]) => [k, resolve(theme, v)]),
  );
}

/** Apply a theme's CSS variables to the document */
export function applyTheme(id: ThemeId): void {
  const theme = getTheme(id);
  const root = document.documentElement;

  // Set all base color variables (--navy, --sage, etc.)
  for (const [name, hex] of Object.entries(theme.colors)) {
    root.style.setProperty(`--${name}`, hex);
  }

  // Set semantic variables (--background, --card-bg, etc.)
  for (const [name, colorKey] of Object.entries(theme.semantic)) {
    root.style.setProperty(`--${name}`, `var(--${colorKey})`);
  }

  // Also update Tailwind's --color-* variables so utility classes react immediately
  for (const [name, hex] of Object.entries(theme.colors)) {
    root.style.setProperty(`--color-${name}`, hex);
  }
  for (const [name, colorKey] of Object.entries(theme.semantic)) {
    const hex = resolve(theme, colorKey);
    root.style.setProperty(`--color-${name}`, hex);
  }

  root.setAttribute('data-theme', id);
}

// --- Backwards-compatible exports using default theme ---
const defaultTheme = getTheme(config.defaultTheme as ThemeId);

export const colors = defaultTheme.colors;
export const semantic = getSemantic(defaultTheme);
export const penColors = getPenColors(defaultTheme);
export const defaultColor = getDefaultColor(defaultTheme);

export default config;

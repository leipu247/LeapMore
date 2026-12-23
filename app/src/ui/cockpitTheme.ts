export const COCKPIT_THEME_MODES = {
  'auto-system': '跟随系统日夜',
  'auto-sun': '按日夜时段自动 (06:30–18:30)',
  'day-warm': '雪山日景 (浅色)',
  'night-obsidian': '极光夜景 (深色)',
} as const;

export type CockpitThemeMode = keyof typeof COCKPIT_THEME_MODES;
export type ResolvedCockpitTheme = 'day-warm' | 'night-obsidian';

const SUNRISE_MINUTES = 6 * 60 + 30;
const SUNSET_MINUTES = 18 * 60 + 30;

export function normalizeCockpitThemeMode(raw: unknown): CockpitThemeMode {
  if (typeof raw === 'string') {
    if (Object.prototype.hasOwnProperty.call(COCKPIT_THEME_MODES, raw)) {
      return raw as CockpitThemeMode;
    }
    if (raw === 'light') return 'day-warm';
    if (raw === 'dark') return 'night-obsidian';
    if (raw === 'system') return 'auto-system';
  }
  return 'auto-system';
}

export function resolveCockpitTheme(
  mode: CockpitThemeMode,
  systemScheme: 'light' | 'dark',
  now: Date = new Date(),
): ResolvedCockpitTheme {
  const normalized = normalizeCockpitThemeMode(mode);
  if (normalized === 'day-warm' || normalized === 'night-obsidian') {
    return normalized;
  }
  if (normalized === 'auto-sun') {
    const minutes = now.getHours() * 60 + now.getMinutes();
    return minutes >= SUNRISE_MINUTES && minutes < SUNSET_MINUTES
      ? 'day-warm'
      : 'night-obsidian';
  }
  return systemScheme === 'dark' ? 'night-obsidian' : 'day-warm';
}

export function cockpitThemeToColorScheme(
  resolved: ResolvedCockpitTheme,
): 'light' | 'dark' {
  return resolved === 'night-obsidian' ? 'dark' : 'light';
}

export function cockpitThemeToMetaColor(
  resolved: ResolvedCockpitTheme,
): '#C2E0F8' | '#0B1C33' {
  return resolved === 'night-obsidian' ? '#0B1C33' : '#C2E0F8';
}

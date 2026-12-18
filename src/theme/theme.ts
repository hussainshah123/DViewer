// The single source of truth for every colour, radius, spacing step, font size and duration in the
// mobile viewer. Values are copied from the desktop app's app/qml/Theme/Theme.qml and
// theme_guide.md (the 2026 "control room" redesign) so both clients look like one product.
//
// Same rule as the desktop: no literal hex colour outside this file. A light theme later keeps the
// token names and swaps the values.

import { Platform } from 'react-native';

const rgba = (hex: string, alpha: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};

// The phone's "deep space" look: near-black at the top falling into electric blue. Action is a
// bright blue rather than the desktop's red-orange, so the whole screen reads as one colour family;
// cyan still means "the network".
const ACCENT = '#2F80FF';
const SIGNAL = '#39C6EA';
const ONLINE = '#3DDC84';

export const palette = {
  // Surfaces. Panels are translucent so the backdrop gradient glows through them.
  // Lean: flat, opaque surfaces one step apart; borders are barely-there white hairlines.
  chrome: 'rgba(7, 9, 14, 0.85)',
  canvas: '#07090E',
  surface: 'rgba(14, 18, 26, 0.5)',
  raised: '#151A24',
  pressed: '#1C2230',
  hairline: 'rgba(255, 255, 255, 0.06)',
  panelTop: 'rgba(14, 18, 26, 0.5)',
  panelBottom: 'rgba(14, 18, 26, 0.5)',
  panelBorder: 'rgba(255, 255, 255, 0.07)',
  field: '#090C12',

  // Bright blue means "you act here". Never body text.
  accent: ACCENT,
  accentHover: '#5A9BFF',
  accentPressed: '#1C63D6',
  accentDeep: '#1747C9',
  accentWash: rgba(ACCENT, 0.16),
  accentGlow: rgba(ACCENT, 0.42),

  // Signal cyan means "the network". Never swapped with the accent.
  signal: SIGNAL,
  signalBright: '#8BE6FF',
  signalDim: rgba(SIGNAL, 0.4),
  signalFaint: rgba(SIGNAL, 0.1),
  gridLine: rgba(SIGNAL, 0.06),

  // The full-screen backdrop: black -> midnight -> blue, with two drifting light pools.
  backdropTop: '#000000',
  backdropMid: '#030B22',
  backdropBottom: '#0A2C6E',
  glowBlue: '#1F5CFF',
  glowCyan: '#00B8FF',
  glowViolet: '#4B3BFF',

  textPrimary: '#EDF1F6',
  textSecondary: '#A4AFBF',
  textMuted: '#7A8698',
  textDisabled: '#4A5566',
  textOnAccent: '#FFFFFF',

  statusOnline: ONLINE,
  statusOnlineWash: rgba(ONLINE, 0.08),
  statusOnlineBorder: rgba(ONLINE, 0.35),
  statusAway: '#E5AF52',
  statusOffline: '#7A8698',
  statusError: '#F2545B',
  statusErrorWash: rgba('#F2545B', 0.1),

  scrim: rgba('#00030A', 0.78),

  // The phone frame drawn around a remote phone's screen.
  deviceBezel: '#101319',
  deviceEdge: rgba('#FFFFFF', 0.16),
  deviceNavKey: rgba('#FFFFFF', 0.06),
  transparent: 'transparent',
} as const;

export const radius = {
  none: 0,
  button: 6,
  field: 8,
  card: 10,
  panel: 14,
} as const;

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  // The desktop gutter is 32px; a phone gets 16 so the access ID still fits one line.
  gutter: 16,
  section: 28,
  tileGap: 10,
} as const;

// Work Sans for the sans side, bundled (android/app/src/main/res/font, registered as "Work Sans"
// in MainApplication; 400/500/600/700). The system monospace stays the "instrument" layer
// (access IDs, eyebrows, badges, readouts).
export const font = {
  family: 'Work Sans',
  mono: Platform.select({ ios: 'Menlo', default: 'monospace' }),
} as const;

type Role =
  | 'display'
  | 'hero'
  | 'title'
  | 'tab'
  | 'heading'
  | 'body'
  | 'caption'
  | 'eyebrow'
  | 'mono'
  | 'label';

// theme_guide.md's type table. The display role drops from 46 to 38 on a phone so ten grouped
// digits fit a 360dp-wide screen.
export const typography: Record<
  Role,
  {
    size: number;
    weight: '400' | '600' | '700';
    mono: boolean;
    tracking: number;
    upper: boolean;
  }
> = {
  display: { size: 38, weight: '700', mono: true, tracking: 1, upper: false },
  hero: { size: 22, weight: '700', mono: false, tracking: 0, upper: false },
  title: { size: 20, weight: '600', mono: false, tracking: 0, upper: false },
  tab: { size: 15, weight: '400', mono: false, tracking: 0, upper: false },
  heading: { size: 15, weight: '600', mono: false, tracking: 0, upper: false },
  body: { size: 14, weight: '400', mono: false, tracking: 0, upper: false },
  caption: { size: 13, weight: '400', mono: false, tracking: 0, upper: false },
  eyebrow: { size: 12, weight: '400', mono: true, tracking: 1.2, upper: true },
  mono: { size: 13, weight: '400', mono: true, tracking: 0, upper: false },
  label: { size: 11, weight: '400', mono: false, tracking: 0, upper: false },
};
export type TextRole = Role;

// Nothing a user triggers animates longer than 220ms. The radar's ambient loops are the one
// exception, and they stop entirely under the system's reduced-motion setting.
export const motion = {
  fast: 90,
  medium: 140,
  slow: 220,
  sweepMs: 4800,
  // Ambient backdrop: slow enough to read as light moving, never as something to look at.
  driftMs: 14000,
  sheenMs: 3600,
  enterMs: 420,
  stagger: 70,
  pulseMs: 3200,
  spinMs: 1400,
} as const;

export const metrics = {
  headerHeight: 56,
  brandUnderline: 3,
  connectFieldHeight: 56,
  tabBarHeight: 48,
  buttonHeight: 36,
  ctaHeight: 52,
  // Android's minimum touch target is 48dp; the desktop's 28px floor is for a mouse.
  minHitTarget: 48,
  iconSize: 18,
  hairlineWidth: 1,
  heroPadding: 20,
  pillHeight: 34,
  radarTilt: 0.56,
  toolbarOpacity: 0.95,
  toolbarHideDelayMs: 3000,
  // A remote phone is shown inside a frame: bezel thickness, and the Back/Home/Recents bar below.
  deviceBezel: 10,
  deviceNavHeight: 56,
} as const;

export const tiles = {
  navy: { from: '#23345C', to: '#16233F', ink: '#E4EAF5' },
  magenta: { from: '#C0538A', to: '#9E4374', ink: '#FFFFFF' },
  steel: { from: '#3E6C9C', to: '#2B4F77', ink: '#FFFFFF' },
  // Amber and lavender are light tiles and take DARK ink.
  amber: { from: '#F0C476', to: '#E0A94D', ink: '#4A3512' },
  lavender: { from: '#B098C6', to: '#9179AC', ink: '#2A1B38' },
  rust: { from: '#7A3B2D', to: '#5E2C22', ink: '#F5E4DF' },
} as const;
export type TileName = keyof typeof tiles;

// "1 234 567 890". Always a string: leading zeros are significant.
export function groupAddress(digits: string): string {
  if (digits.length !== 10) {
    return digits;
  }
  return `${digits.slice(0, 1)} ${digits.slice(1, 4)} ${digits.slice(
    4,
    7,
  )} ${digits.slice(7)}`;
}

// Same grouping while the user is still typing, so the field never jumps when the tenth digit
// lands.
export function groupPartial(digits: string): string {
  const groups = [1, 3, 3, 3];
  const out: string[] = [];
  let i = 0;
  for (const g of groups) {
    if (i >= digits.length) {
      break;
    }
    out.push(digits.slice(i, i + g));
    i += g;
  }
  return out.join(' ');
}

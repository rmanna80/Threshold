/**
 * Threshold design tokens — "whiskey lounge".
 *
 * Warm, low-lit and calm: dark oak and leather surfaces, cream text, whiskey-amber highlights and
 * brass details, with a classic serif for headings. The mood is a quiet bar, never a party: the
 * product exists to help people pace themselves and drink less.
 *
 * Colour rules: amber is the brand accent; green is reserved for *completed moderation goals*
 * (e.g. an alcohol-free day achieved) and is never used as a "safe to keep drinking" signal during
 * a session; red is reserved for genuine safety content.
 */

export const palette = {
  oak950: '#140E0A',
  oak900: '#1C1410',
  oak850: '#241A14',
  oak800: '#2E2219',
  oak700: '#3E2E22',
  oak600: '#57432F',
  cream: '#F5ECDD',
  parchment: '#DCCBB2',
  tobacco: '#AE9A80',
  amber500: '#E3A24C',
  amber400: '#F0BC6D',
  amber700: '#B3772A',
  amberTint: 'rgba(227, 162, 76, 0.15)',
  brass: '#C9A66B',
  brassTint: 'rgba(201, 166, 107, 0.22)',
  sage500: '#A3C297',
  sageTint: 'rgba(163, 194, 151, 0.15)',
  ember500: '#EE7A68',
  emberTint: 'rgba(238, 122, 104, 0.15)',
  smoke400: '#9FB4C6',
  smokeTint: 'rgba(159, 180, 198, 0.14)',
} as const;

export const colors = {
  background: palette.oak950,
  surface: palette.oak900,
  surfaceRaised: palette.oak850,
  surfaceHighlight: palette.oak800,
  border: palette.oak700,
  borderStrong: palette.oak600,
  textPrimary: palette.cream,
  textSecondary: palette.parchment,
  textTertiary: palette.tobacco,
  accent: palette.amber500,
  accentPressed: palette.amber700,
  accentTint: palette.amberTint,
  /** Hairlines, icons and small flourishes. */
  brass: palette.brass,
  brassTint: palette.brassTint,
  /** Only for completed moderation goals. */
  goalComplete: palette.sage500,
  goalCompleteTint: palette.sageTint,
  /** Only for safety-critical information. */
  safety: palette.ember500,
  safetyTint: palette.emberTint,
  /** Neutral informational (physiology, water). */
  info: palette.smoke400,
  infoTint: palette.smokeTint,
  /** Data provenance chips. */
  observed: palette.parchment,
  estimated: palette.amber400,
  missing: palette.tobacco,
  experimental: palette.smoke400,
} as const;

/** iOS ships Georgia; used for headings to give the lounge feel. Body text stays the system font. */
export const fonts = {
  serif: 'Georgia',
} as const;

export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radii = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;

export const typography = {
  display: { fontSize: 44, lineHeight: 52, fontWeight: '700' as const, fontFamily: fonts.serif },
  title1: { fontSize: 32, lineHeight: 38, fontWeight: '700' as const, fontFamily: fonts.serif },
  title2: { fontSize: 23, lineHeight: 29, fontWeight: '700' as const, fontFamily: fonts.serif },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' as const },
  body: { fontSize: 17, lineHeight: 24, fontWeight: '400' as const },
  callout: { fontSize: 15, lineHeight: 21, fontWeight: '400' as const },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400' as const },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' as const, letterSpacing: 0.3 },
  numeric: { fontSize: 34, lineHeight: 40, fontWeight: '600' as const, fontVariant: ['tabular-nums'] as const },
  hero: { fontSize: 64, lineHeight: 70, fontWeight: '300' as const, fontVariant: ['tabular-nums'] as const, letterSpacing: -1 },
} as const;

export const motion = {
  /** Durations in ms. Respect reduce-motion: callers must skip animation when it is enabled. */
  fast: 150,
  standard: 250,
  slow: 400,
} as const;

export const minTouchTarget = 44;

export type ColorToken = keyof typeof colors;

/** WCAG relative luminance contrast ratio for two #RRGGBB colours. */
export function contrastRatio(hexA: string, hexB: string): number {
  const lum = (hex: string) => {
    const m = /^#([0-9a-f]{6})$/i.exec(hex);
    if (!m?.[1]) throw new Error(`Expected #RRGGBB, got ${hex}`);
    const n = parseInt(m[1], 16);
    const channel = (c: number) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
  };
  const [a, b] = [lum(hexA), lum(hexB)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

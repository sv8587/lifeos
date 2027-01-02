/**
 * Official LifeOS Brand Tokens & Editorial Chart Palette
 * Luxury Burgundy × Modern Editorial × Personal Productivity
 */
export const LIFEOS_BRAND = {
  deepBurgundy: '#3B101B',
  wineMaroon: '#651C2B',
  dustyRose: '#8E4655',
  blushPink: '#D7A6AD',
  champagne: '#E4CDAF',
  warmIvory: '#F7F0E8',
  white: '#FFFFFF',
  mutedSage: '#A5A77C',
  slateBlue: '#8299AC',
  terracotta: '#C58A56',
  mutedLavender: '#B9A5C9',
} as const;

export const LIFEOS_CHART_COLORS = [
  '#651C2B', // Wine Maroon
  '#8E4655', // Dusty Rose
  '#A5A77C', // Muted Sage
  '#8299AC', // Slate Blue
  '#C58A56', // Terracotta
  '#B9A5C9', // Muted Lavender
  '#D7A6AD', // Blush Pink
  '#E4CDAF', // Champagne
] as const;

export const LIFEOS_CHART_COLORS_DARK = [
  '#D7A6AD', // Blush Pink
  '#E4CDAF', // Champagne
  '#BCC092', // Bright Sage
  '#A2BAD0', // Bright Slate Blue
  '#DFB07E', // Soft Terracotta
  '#CBB8DA', // Soft Lavender
  '#B86B7B', // Rose
  '#9A4B5C', // Wine Highlight
] as const;

export function resolveBrandPrimary(savedPrimary?: string | null, isDark?: boolean): string {
  const raw = (savedPrimary || '').trim().toLowerCase();
  const isLegacy =
    !raw ||
    raw === '#0f766e' ||
    raw === '#6d52c7' ||
    raw === '#a78bfa';
  if (isLegacy) {
    return isDark ? LIFEOS_BRAND.blushPink : LIFEOS_BRAND.wineMaroon;
  }
  return savedPrimary!.trim();
}

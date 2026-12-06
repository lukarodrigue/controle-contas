import type { TextStyle } from 'react-native';

/**
 * Tokens do sistema visual (Especificação das Telas, seção "Sistema visual").
 * Mesmos valores do arquivo centavo_design_system.md exportado do Stitch.
 */
export const colors = {
  background: '#F6F7F5',
  surface: '#FFFFFF',
  surfaceMuted: '#EEF0EC',
  border: '#E2E5DF',
  textPrimary: '#15171A',
  textSecondary: '#5B6168',
  textMuted: '#6B7178',
  primary: '#2D4B9A',
  onPrimary: '#FFFFFF',
  primarySoft: '#E8EDF8',
  success: '#276B43',
  successSoft: '#E6F3EB',
  warning: '#8A560C',
  warningSoft: '#FBF1DE',
  danger: '#B03A27',
  dangerSoft: '#FBE9E6',
  backdrop: 'rgba(0,0,0,0.4)',
  toast: '#15171A',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  pageMargin: 16,
  cardGap: 12,
} as const;

export const radius = {
  card: 16,
  control: 12,
  sheet: 20,
  full: 9999,
} as const;

/** Nomes das fontes carregadas em src/app/_layout.tsx. */
export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
} as const;

const tabular: TextStyle['fontVariant'] = ['tabular-nums'];

export const typography = {
  display: { fontFamily: fonts.semibold, fontSize: 40, lineHeight: 48, letterSpacing: -0.5, fontVariant: tabular },
  title: { fontFamily: fonts.semibold, fontSize: 22, lineHeight: 28, letterSpacing: -0.2 },
  heading: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 22, letterSpacing: -0.1 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 20 },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, fontVariant: tabular },
  caption: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  small: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16, letterSpacing: 0.1 },
} satisfies Record<string, TextStyle>;

export type TypographyVariant = keyof typeof typography;
export type ColorName = keyof typeof colors;

/** Área mínima de toque (44 x 44 pt). */
export const TOUCH = 44;

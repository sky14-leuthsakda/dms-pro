import type { TextStyle } from 'react-native';

/**
 * Shared typography, spacing, and border-radius tokens aligned with docs/DESIGN_SYSTEM.md.
 * Numeric fontWeight is intentionally omitted from textStyles so Android applies the
 * exact @expo-google-fonts/* weight via fontFamily instead of falling back to Roboto.
 */
export const fontFamilies = {
  laoLight: 'NotoSansLao_300Light',
  laoRegular: 'NotoSansLao_400Regular',
  laoMedium: 'NotoSansLao_500Medium',
  laoSemiBold: 'NotoSansLao_600SemiBold',
  laoBold: 'NotoSansLao_700Bold',
  latinLight: 'Lexend_300Light',
  latinRegular: 'Lexend_400Regular',
  latinMedium: 'Lexend_500Medium',
  latinSemiBold: 'Lexend_600SemiBold',
  latinBold: 'Lexend_700Bold',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
  xxxxl: 48,
} as const;

export const radii = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 16,
  pill: 9999,
} as const;

export interface TextStyles {
  h1: TextStyle;
  h2: TextStyle;
  h3: TextStyle;
  body: TextStyle;
  bodyMedium: TextStyle;
  bodySemiBold: TextStyle;
  caption: TextStyle;
  button: TextStyle;
  badge: TextStyle;
  brand: TextStyle;
  metric: TextStyle;
}

export const textStyles: TextStyles = {
  h1: {
    fontFamily: fontFamilies.laoBold,
    fontSize: 24,
    lineHeight: 38,
  },
  h2: {
    fontFamily: fontFamilies.laoBold,
    fontSize: 20,
    lineHeight: 32,
  },
  h3: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 17,
    lineHeight: 26,
  },
  body: {
    fontFamily: fontFamilies.laoRegular,
    fontSize: 15,
    lineHeight: 24,
  },
  bodyMedium: {
    fontFamily: fontFamilies.laoMedium,
    fontSize: 15,
    lineHeight: 24,
  },
  bodySemiBold: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 15,
    lineHeight: 24,
  },
  caption: {
    fontFamily: fontFamilies.laoRegular,
    fontSize: 12,
    lineHeight: 20,
  },
  button: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 16,
    lineHeight: 24,
  },
  badge: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 11,
    lineHeight: 18,
  },
  brand: {
    fontFamily: fontFamilies.latinBold,
    fontSize: 22,
    lineHeight: 30,
    letterSpacing: 0.8,
  },
  metric: {
    fontFamily: fontFamilies.latinBold,
    fontSize: 24,
    lineHeight: 32,
  },
};

export const typography = {
  fontFamilies,
  spacing,
  radii,
  textStyles,
} as const;

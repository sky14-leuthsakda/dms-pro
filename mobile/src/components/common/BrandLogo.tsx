import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Rect, Path, Circle } from 'react-native-svg';
import { colors, fontFamilies } from '../../theme';

export interface BrandLogoProps {
  size?: number;
  variant?: 'filled' | 'outline' | 'inverse';
  showWordmark?: boolean;
  lightWordmark?: boolean;
}

/**
 * Shared SkyDocs brand mark matching frontend/static/img/favicon.svg and logo-mark.svg.
 * Features a 4-quadrant rounded square with a folded document corner and central 4-point star.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 56,
  variant = 'filled',
  showWordmark = false,
  lightWordmark = false,
}) => {
  const isFilled = variant === 'filled';
  const isInverse = variant === 'inverse';

  const primaryPetal = isInverse ? colors.onPrimary : colors.primary;
  const secondaryPetal = isInverse ? colors.brandSoft : colors.info;
  const foldFlap = isInverse ? colors.primaryDeep : colors.primaryLight;
  const sparkleStroke = isInverse ? colors.onPrimary : colors.primary;
  const centerDot = isInverse ? colors.onPrimary : colors.info;

  return (
    <View style={styles.container}>
      <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
        {isFilled && (
          <Rect width="64" height="64" rx="16" fill={colors.surface} />
        )}
        {/* Top-left quadrant */}
        <Path
          d="M18 6H30.6V17C27.4 22.8 22.8 27.4 17 30.6H6V18C6 11.37 11.37 6 18 6Z"
          fill={primaryPetal}
        />
        {/* Top-right quadrant with folded document corner */}
        <Path
          d="M33.4 6H47L58 17V30.6H47C41.2 27.4 36.6 22.8 33.4 17V6Z"
          fill={secondaryPetal}
        />
        {/* Folded corner flap */}
        <Path d="M47 6V17H58L47 6Z" fill={foldFlap} />
        {/* Bottom-left quadrant */}
        <Path
          d="M6 33.4H17C22.8 36.6 27.4 41.2 30.6 47V58H18C11.37 58 6 52.63 6 46V33.4Z"
          fill={secondaryPetal}
        />
        {/* Bottom-right quadrant */}
        <Path
          d="M47 33.4H58V46C58 52.63 52.63 58 46 58H33.4V47C36.6 41.2 41.2 36.6 47 33.4Z"
          fill={primaryPetal}
        />
        {/* Center sparkle ring & focal dot */}
        <Path
          d="M32 20.5C34.2 25.9 38.1 29.8 43.5 32C38.1 34.2 34.2 38.1 32 43.5C29.8 38.1 25.9 34.2 20.5 32C25.9 29.8 29.8 25.9 32 20.5Z"
          stroke={sparkleStroke}
          strokeWidth={isFilled ? 2.2 : 2.5}
          strokeLinejoin="round"
        />
        <Circle cx="32" cy="32" r="4.5" fill={centerDot} />
      </Svg>

      {showWordmark && (
        <Text style={[styles.wordmark, lightWordmark && styles.wordmarkLight]}>
          Sky
          <Text
            style={[
              styles.wordmarkBold,
              lightWordmark && styles.wordmarkLightBold,
            ]}
          >
            Docs
          </Text>
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
  },
  wordmark: {
    marginTop: 10,
    fontFamily: fontFamilies.latinSemiBold,
    fontSize: 24,
    lineHeight: 32,
    color: colors.text,
    letterSpacing: 0.4,
  },
  wordmarkBold: {
    fontFamily: fontFamilies.latinBold,
    color: colors.primary,
  },
  wordmarkLight: {
    color: colors.onPrimary,
  },
  wordmarkLightBold: {
    color: colors.onPrimary,
  },
});

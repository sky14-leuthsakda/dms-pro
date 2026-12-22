import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Rect, Path, Line, Circle } from 'react-native-svg';
import { colors, fontFamilies } from '../../theme';

export interface BrandLogoProps {
  size?: number;
  variant?: 'filled' | 'outline';
  showWordmark?: boolean;
}

/**
 * Shared DMS Pro brand mark matching frontend/static/img/favicon.svg and logo-mark.svg.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 56,
  variant = 'filled',
  showWordmark = false,
}) => {
  const isFilled = variant === 'filled';

  return (
    <View style={styles.container}>
      <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
        {isFilled ? (
          <>
            <Rect width="64" height="64" rx="14" fill={colors.primary} />
            <Path
              d="M13 40.5V12.5C13 11.12 14.12 10 15.5 10H30.5V16.5H20.5C19.4 16.5 18.5 17.4 18.5 18.5V43H15.5C14.12 43 13 41.88 13 40.5Z"
              fill={colors.surface}
            />
            <Path d="M32 10L37 15H32V10Z" fill={colors.surface} />
            <Path
              d="M21 21.5C21 20.12 22.12 19 23.5 19H39.5V25.5H46V35.2C45.67 35.07 45.34 35 45 35C39.2 35 34.5 39.7 34.5 45.5C34.5 47.6 35.12 49.55 36.18 51.18C35.8 51.06 35.4 51 35 51H23.5C22.12 51 21 49.88 21 48.5V21.5Z"
              fill={colors.surface}
            />
            <Path d="M41 19L46 24H41V19Z" fill={colors.surface} />
            <Rect x="26" y="29" width="15" height="2.6" rx="1.3" fill={colors.primary} />
            <Rect x="26" y="34.5" width="15" height="2.6" rx="1.3" fill={colors.primary} />
            <Rect x="26" y="40" width="9.5" height="2.6" rx="1.3" fill={colors.primary} />
            <Circle cx="45" cy="45.5" r="8.5" fill={colors.surface} />
            <Path
              d="M41.3 45.7L43.8 48.2L48.9 43"
              stroke={colors.primary}
              strokeWidth={2.6}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        ) : (
          <>
            <Path
              d="M13 41V13C13 11.62 14.12 10.5 15.5 10.5H31V15.5H36V17.5"
              stroke={colors.primary}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Path
              d="M13 41C13 42.38 14.12 43.5 15.5 43.5H19"
              stroke={colors.primary}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Path
              d="M31 10.5L36 15.5"
              stroke={colors.primary}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Path
              d="M21 21.5C21 20.12 22.12 19 23.5 19H40V24.5H45.5V35"
              stroke={colors.primary}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Path
              d="M21 21.5V48.5C21 49.88 22.12 51 23.5 51H34.5"
              stroke={colors.primary}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Path
              d="M40 19L45.5 24.5"
              stroke={colors.primary}
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <Line
              x1="26"
              y1="29.5"
              x2="40"
              y2="29.5"
              stroke={colors.primary}
              strokeWidth={2.8}
              strokeLinecap="round"
            />
            <Line
              x1="26"
              y1="35"
              x2="40"
              y2="35"
              stroke={colors.primary}
              strokeWidth={2.8}
              strokeLinecap="round"
            />
            <Line
              x1="26"
              y1="40.5"
              x2="34.5"
              y2="40.5"
              stroke={colors.primary}
              strokeWidth={2.8}
              strokeLinecap="round"
            />
            <Circle cx="45" cy="45.5" r="8.5" fill={colors.primary} />
            <Path
              d="M41.3 45.7L43.8 48.2L48.9 43"
              stroke={colors.surface}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}
      </Svg>

      {showWordmark && (
        <Text style={styles.wordmark}>
          DMS <Text style={styles.wordmarkBold}>PRO</Text>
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
    fontSize: 22,
    lineHeight: 30,
    color: colors.text,
    letterSpacing: 0.8,
  },
  wordmarkBold: {
    fontFamily: fontFamilies.latinBold,
    color: colors.primary,
  },
});

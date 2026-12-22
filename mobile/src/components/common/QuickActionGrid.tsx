import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { colors, fontFamilies, radii, shadows, spacing } from '../../theme';

export interface QuickActionItem {
  key: string;
  label: string;
  icon: React.ReactNode;
  badgeCount?: number;
  iconBgColor?: string;
  onPress: () => void;
}

export interface QuickActionGridProps {
  items: QuickActionItem[];
}

/**
 * 4-column enterprise quick-action tile grid matching standard Lao super-app dashboard patterns.
 */
export const QuickActionGrid: React.FC<QuickActionGridProps> = ({ items }) => {
  return (
    <View style={styles.grid}>
      {items.map((item) => (
        <TouchableOpacity
          key={item.key}
          style={styles.tile}
          onPress={item.onPress}
          activeOpacity={0.75}
        >
          <View
            style={[
              styles.iconBox,
              { backgroundColor: item.iconBgColor || colors.primaryLight },
            ]}
          >
            {item.icon}
            {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>
                  {item.badgeCount > 99 ? '99+' : item.badgeCount}
                </Text>
              </View>
            )}
          </View>
          <Text style={styles.label} numberOfLines={2}>
            {item.label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -spacing.xs,
  },
  tile: {
    width: '25%',
    paddingHorizontal: spacing.xs,
    marginBottom: spacing.md,
    alignItems: 'center',
  },
  iconBox: {
    width: 58,
    height: 58,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    position: 'relative',
    ...shadows.sm,
  },
  badge: {
    position: 'absolute',
    top: -5,
    right: -5,
    minWidth: 20,
    height: 20,
    borderRadius: radii.pill,
    backgroundColor: colors.danger,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.surface,
  },
  badgeText: {
    fontFamily: fontFamilies.latinBold,
    fontSize: 10,
    lineHeight: 14,
    color: colors.onPrimary,
  },
  label: {
    fontFamily: fontFamilies.laoMedium,
    fontSize: 12,
    lineHeight: 18,
    color: colors.textPrimary,
    textAlign: 'center',
    marginTop: 6,
  },
});

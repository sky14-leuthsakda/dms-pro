import { Platform, type ViewStyle } from 'react-native';

/**
 * Shared cross-platform elevation and shadow tokens for DMS Pro Mobile.
 */
export const shadows: Record<'sm' | 'md' | 'lg' | 'fab', ViewStyle> = {
  sm: Platform.select({
    web: {
      boxShadow: '0px 2px 8px rgba(15, 23, 42, 0.06)',
    } as ViewStyle,
    default: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.06,
      shadowRadius: 6,
      elevation: 2,
    },
  }),
  md: Platform.select({
    web: {
      boxShadow: '0px 6px 16px rgba(15, 23, 42, 0.08)',
    } as ViewStyle,
    default: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.08,
      shadowRadius: 12,
      elevation: 4,
    },
  }),
  lg: Platform.select({
    web: {
      boxShadow: '0px 10px 24px rgba(15, 23, 42, 0.12)',
    } as ViewStyle,
    default: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.12,
      shadowRadius: 16,
      elevation: 8,
    },
  }),
  fab: Platform.select({
    web: {
      boxShadow: '0px 6px 16px rgba(37, 99, 235, 0.32)',
    } as ViewStyle,
    default: {
      shadowColor: '#2563EB',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.32,
      shadowRadius: 10,
      elevation: 6,
    },
  }),
};

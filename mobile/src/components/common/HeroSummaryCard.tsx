import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Eye, EyeOff, RefreshCw, User as UserIcon } from 'lucide-react-native';
import { ProtectedImage } from './ProtectedImage';
import type { DashboardCounts } from '../../types/document';
import type { User } from '../../types/auth';
import { colors, fontFamilies, radii, shadows, spacing, textStyles } from '../../theme';

export interface HeroSummaryCardProps {
  user?: User | null;
  counts?: DashboardCounts | null;
  avatarVersion?: number;
  hideMetrics: boolean;
  onToggleHideMetrics: () => void;
  onRefresh: () => void;
  refreshing?: boolean;
  onPressDocuments: () => void;
  onPressPendingSignatures: () => void;
  onPressSentRequests: () => void;
}

const ROLE_LABELS: Record<string, string> = {
  admin: 'ຜູ້ດູແລລະບົບ',
  ceo: 'ຜູ້ອຳນວຍການ',
  manager: 'ຫົວໜ້າພະແນກ',
  employee: 'ພະນັກງານ',
};

/**
 * Floating royal-blue summary card overlapping the curved top app header.
 */
export const HeroSummaryCard: React.FC<HeroSummaryCardProps> = ({
  user,
  counts,
  avatarVersion,
  hideMetrics,
  onToggleHideMetrics,
  onRefresh,
  refreshing = false,
  onPressDocuments,
  onPressPendingSignatures,
  onPressSentRequests,
}) => {
  const displayName = user?.fullName || user?.username || 'ຜູ້ໃຊ້ລະບົບ';
  const roleLabel = (user?.role && ROLE_LABELS[user.role]) || 'ພະນັກງານ';
  const departmentLabel = user?.department || 'ອົງກອນ SkyDocs';

  const formatMetric = (val?: number) => (hideMetrics ? '••' : String(val ?? 0));

  return (
    <View style={styles.card}>
      {/* Top User Identity + Utility Controls */}
      <View style={styles.topRow}>
        <View style={styles.identityRow}>
          <ProtectedImage
            uri={user?.avatarUrl}
            refreshKey={avatarVersion}
            resizeMode="cover"
            style={styles.avatarImage}
            containerStyle={styles.avatarCircle}
            fallback={<UserIcon size={22} color={colors.primary} />}
          />
          <View style={styles.userTextWrap}>
            <Text style={styles.greetingName} numberOfLines={1}>
              {displayName}
            </Text>
            <View style={styles.metaRow}>
              <View style={styles.roleBadge}>
                <Text style={styles.roleBadgeText}>{roleLabel}</Text>
              </View>
              <Text style={styles.departmentText} numberOfLines={1}>
                • {departmentLabel}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.utilityActions}>
          <TouchableOpacity
            style={styles.utilityBtn}
            onPress={onRefresh}
            disabled={refreshing}
            accessibilityLabel="ໂຫຼດຂໍ້ມູນໃໝ່"
          >
            <RefreshCw size={16} color={colors.onPrimary} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.utilityBtn}
            onPress={onToggleHideMetrics}
            accessibilityLabel={hideMetrics ? 'ສະແດງຕົວເລກ' : 'ເຊື່ອງຕົວເລກ'}
          >
            {hideMetrics ? (
              <Eye size={16} color={colors.onPrimary} />
            ) : (
              <EyeOff size={16} color={colors.onPrimary} />
            )}
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.divider} />

      {/* Bottom 3-Column Metrics */}
      <View style={styles.metricsRow}>
        <TouchableOpacity
          style={styles.metricCell}
          onPress={onPressDocuments}
          activeOpacity={0.75}
        >
          <Text style={styles.metricValue}>{formatMetric(counts?.accessibleDocuments)}</Text>
          <Text style={styles.metricLabel} numberOfLines={1}>
            ເອກະສານທັງໝົດ
          </Text>
        </TouchableOpacity>

        <View style={styles.metricSeparator} />

        <TouchableOpacity
          style={styles.metricCell}
          onPress={onPressPendingSignatures}
          activeOpacity={0.75}
        >
          <Text style={[styles.metricValue, styles.pendingHighlight]}>
            {formatMetric(counts?.pendingSignatures)}
          </Text>
          <Text style={styles.metricLabel} numberOfLines={1}>
            ລໍຖ້າຂ້ອຍເຊັນ
          </Text>
        </TouchableOpacity>

        <View style={styles.metricSeparator} />

        <TouchableOpacity
          style={styles.metricCell}
          onPress={onPressSentRequests}
          activeOpacity={0.75}
        >
          <Text style={styles.metricValue}>{formatMetric(counts?.sentSignatureRequests)}</Text>
          <Text style={styles.metricLabel} numberOfLines={1}>
            ຄຳຂໍທີ່ຂ້ອຍສົ່ງ
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.primaryDeep,
    borderRadius: radii.xl,
    padding: spacing.base,
    borderWidth: 1,
    borderColor: colors.headerBorder,
    ...shadows.lg,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  identityRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatarCircle: {
    width: 46,
    height: 46,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: colors.headerBorder,
  },
  avatarImage: {
    width: 46,
    height: 46,
    borderRadius: radii.pill,
  },
  userTextWrap: {
    flex: 1,
  },
  greetingName: {
    ...textStyles.h3,
    fontSize: 16,
    color: colors.onPrimary,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  roleBadge: {
    backgroundColor: colors.headerTint,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  roleBadgeText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 11,
    lineHeight: 16,
    color: colors.onPrimary,
  },
  departmentText: {
    fontFamily: fontFamilies.laoRegular,
    fontSize: 12,
    lineHeight: 18,
    color: colors.headerMuted,
    flexShrink: 1,
  },
  utilityActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  utilityBtn: {
    width: 32,
    height: 32,
    borderRadius: radii.pill,
    backgroundColor: colors.headerTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    height: 1,
    backgroundColor: colors.headerBorder,
    marginVertical: spacing.md,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metricCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 2,
  },
  metricSeparator: {
    width: 1,
    height: 28,
    backgroundColor: colors.headerBorder,
  },
  metricValue: {
    fontFamily: fontFamilies.latinBold,
    fontSize: 22,
    lineHeight: 28,
    color: colors.onPrimary,
  },
  pendingHighlight: {
    color: colors.warningSoft,
  },
  metricLabel: {
    fontFamily: fontFamilies.laoMedium,
    fontSize: 11,
    lineHeight: 16,
    color: colors.headerMuted,
    marginTop: 2,
  },
});

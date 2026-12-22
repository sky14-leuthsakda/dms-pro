import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Bell, Files, FolderOpen, PenTool, ChevronRight } from 'lucide-react-native';
import { DocumentCard } from '../../components/common/DocumentCard';
import { Button } from '../../components/common/Button';
import { dashboardApi } from '../../services/api/dashboard.api';
import { extractApiErrorMessage } from '../../services/api/client';
import type { DashboardSummary } from '../../types/document';
import type { HomeStackParamList } from '../../navigation/types';
import { colors, fontFamilies, radii, spacing, textStyles } from '../../theme';

type HomeNavProp = NativeStackNavigationProp<HomeStackParamList, 'Dashboard'>;

export const DashboardScreen = () => {
  const navigation = useNavigation<HomeNavProp>();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    try {
      setErrorMessage(null);
      const data = await dashboardApi.getSummary();
      setSummary(data);
    } catch (error: unknown) {
      setErrorMessage(extractApiErrorMessage(error, 'ບໍ່ສາມາດໂຫຼດຂໍ້ມູນໜ້າຫຼັກໄດ້'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadSummary();
    }, [loadSummary])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadSummary();
  };

  if (loading && !summary) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (errorMessage && !summary) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>{errorMessage}</Text>
        <Button title="ລອງໃໝ່" onPress={loadSummary} />
      </View>
    );
  }

  const counts = summary?.counts;
  const userName = summary?.user?.fullName || summary?.user?.username || 'ຜູ້ໃຊ້';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      {/* Greeting Banner */}
      <View style={styles.greetingCard}>
        <Text style={styles.greetingLabel}>ສະບາຍດີ,</Text>
        <Text style={styles.greetingName}>{userName}</Text>
        <Text style={styles.greetingMeta}>
          {summary?.user?.department ? `ພະແນກ: ${summary.user.department}` : 'ລະບົບບໍລິຫານເອກະສານ DMS PRO'}
        </Text>
      </View>

      {/* KPI Grid */}
      <View style={styles.kpiGrid}>
        <View style={styles.kpiCard}>
          <View style={[styles.kpiIcon, { backgroundColor: colors.primaryLight }]}>
            <Files size={18} color={colors.primary} />
          </View>
          <Text style={styles.kpiValue}>{counts?.accessibleDocuments ?? 0}</Text>
          <Text style={styles.kpiLabel}>ເອກະສານທີ່ເຂົ້າເຖິງໄດ້</Text>
        </View>

        <View style={styles.kpiCard}>
          <View style={[styles.kpiIcon, { backgroundColor: colors.warningLight }]}>
            <PenTool size={18} color={colors.warning} />
          </View>
          <Text style={styles.kpiValue}>{counts?.pendingSignatures ?? 0}</Text>
          <Text style={styles.kpiLabel}>ລໍຖ້າຂ້ອຍເຊັນ</Text>
        </View>

        <TouchableOpacity
          style={styles.kpiCard}
          onPress={() => navigation.navigate('TemplateList')}
          activeOpacity={0.75}
        >
          <View style={[styles.kpiIcon, { backgroundColor: colors.infoLight }]}>
            <FolderOpen size={18} color={colors.info} />
          </View>
          <Text style={styles.kpiValue}>{counts?.templatesCount ?? 0}</Text>
          <Text style={styles.kpiLabel}>ແບບຟອມອົງກອນ</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.kpiCard}
          onPress={() => navigation.navigate('NotificationList')}
          activeOpacity={0.75}
        >
          <View style={[styles.kpiIcon, { backgroundColor: colors.dangerLight }]}>
            <Bell size={18} color={colors.danger} />
          </View>
          <Text style={styles.kpiValue}>{counts?.unreadNotifications ?? 0}</Text>
          <Text style={styles.kpiLabel}>ແຈ້ງເຕືອນຍັງບໍ່ໄດ້ອ່ານ</Text>
        </TouchableOpacity>
      </View>

      {/* Quick Shortcuts */}
      <View style={styles.shortcutsRow}>
        <TouchableOpacity
          style={styles.shortcutBtn}
          onPress={() => navigation.navigate('TemplateList')}
          activeOpacity={0.8}
        >
          <FolderOpen size={18} color={colors.primary} />
          <Text style={styles.shortcutText}>ແບບຟອມອົງກອນ</Text>
          <ChevronRight size={16} color={colors.textMuted} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.shortcutBtn}
          onPress={() => navigation.navigate('NotificationList')}
          activeOpacity={0.8}
        >
          <Bell size={18} color={colors.primary} />
          <Text style={styles.shortcutText}>ການແຈ້ງເຕືອນ</Text>
          <ChevronRight size={16} color={colors.textMuted} />
        </TouchableOpacity>
      </View>

      {/* Pending Signature Queue */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>ລໍຖ້າເຊັນລ່າສຸດ</Text>
        {summary?.pendingSignatureRequests && summary.pendingSignatureRequests.length > 0 ? (
          summary.pendingSignatureRequests.map((req) => (
            <TouchableOpacity
              key={req.id}
              style={styles.pendingCard}
              onPress={() =>
                navigation.navigate('SignPad', {
                  requestId: req.id,
                  documentTitle: req.document.title,
                  requesterName: req.requester?.fullName || req.requester?.username,
                  message: req.message,
                })
              }
              activeOpacity={0.75}
            >
              <View style={styles.pendingContent}>
                <Text style={styles.pendingTitle} numberOfLines={1}>
                  {req.document.title}
                </Text>
                <Text style={styles.pendingMeta}>
                  ຜູ້ຂໍ: {req.requester?.fullName || req.requester?.username}
                </Text>
              </View>
              <View style={styles.signChip}>
                <Text style={styles.signChipText}>ເຊັນ</Text>
              </View>
            </TouchableOpacity>
          ))
        ) : (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>ບໍ່ມີເອກະສານລໍຖ້າເຊັນ</Text>
          </View>
        )}
      </View>

      {/* Recent Documents */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>ເອກະສານອັບເດດລ່າສຸດ</Text>
        {summary?.recentDocuments && summary.recentDocuments.length > 0 ? (
          summary.recentDocuments.map((doc) => (
            <DocumentCard
              key={doc.id}
              document={doc}
              onPress={() => navigation.navigate('DocumentDetail', { id: doc.id })}
            />
          ))
        ) : (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>ຍັງບໍ່ມີເອກະສານລ່າສຸດ</Text>
          </View>
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.base,
    gap: spacing.base,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    backgroundColor: colors.background,
  },
  errorText: {
    ...textStyles.body,
    fontSize: 14,
    color: colors.danger,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  greetingCard: {
    backgroundColor: colors.primary,
    borderRadius: radii.lg,
    padding: 18,
  },
  greetingLabel: {
    ...textStyles.caption,
    fontSize: 13,
    color: colors.primaryLight,
  },
  greetingName: {
    ...textStyles.h2,
    color: colors.onPrimary,
    marginTop: 2,
  },
  greetingMeta: {
    ...textStyles.caption,
    fontSize: 13,
    color: colors.primaryLight,
    marginTop: spacing.xs,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kpiCard: {
    width: '48.5%',
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  kpiIcon: {
    width: 34,
    height: 34,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  kpiValue: {
    ...textStyles.metric,
    color: colors.textPrimary,
  },
  kpiLabel: {
    ...textStyles.caption,
    color: colors.textSubtle,
    marginTop: 2,
  },
  shortcutsRow: {
    gap: spacing.sm,
  },
  shortcutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: 14,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 10,
  },
  shortcutText: {
    flex: 1,
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 14,
    lineHeight: 22,
    color: colors.textPrimary,
  },
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    ...textStyles.h3,
    fontSize: 16,
    color: colors.textPrimary,
  },
  pendingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: 14,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pendingContent: {
    flex: 1,
    marginRight: 10,
  },
  pendingTitle: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 14,
    lineHeight: 22,
    color: colors.textPrimary,
  },
  pendingMeta: {
    ...textStyles.caption,
    color: colors.textSubtle,
    marginTop: 2,
  },
  signChip: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.sm,
  },
  signChipText: {
    ...textStyles.badge,
    fontSize: 12,
    color: colors.onPrimary,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    padding: spacing.base,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  emptyText: {
    ...textStyles.caption,
    fontSize: 13,
    color: colors.textSubtle,
  },
});

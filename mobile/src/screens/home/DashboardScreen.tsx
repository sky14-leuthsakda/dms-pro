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
import {
  useFocusEffect,
  useNavigation,
  type CompositeNavigationProp,
} from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Bell,
  ChevronRight,
  FileCheck2,
  Files,
  FolderOpen,
  History,
  PenTool,
  Search,
  Stamp,
  Trash2,
  Upload,
  User as UserIcon,
} from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { BrandLogo } from '../../components/common/BrandLogo';
import { Button } from '../../components/common/Button';
import { DocumentCard } from '../../components/common/DocumentCard';
import { HeroSummaryCard } from '../../components/common/HeroSummaryCard';
import {
  QuickActionGrid,
  type QuickActionItem,
} from '../../components/common/QuickActionGrid';
import { SectionHeader } from '../../components/common/SectionHeader';
import { dashboardApi } from '../../services/api/dashboard.api';
import { templatesApi } from '../../services/api/templates.api';
import { extractApiErrorMessage } from '../../services/api/client';
import type {
  DashboardSummary,
  DocumentSpace,
  DocumentTemplate,
} from '../../types/document';
import type {
  AppTabParamList,
  RootStackParamList,
} from '../../navigation/types';
import {
  colors,
  fontFamilies,
  radii,
  shadows,
  spacing,
  textStyles,
} from '../../theme';

type HomeNavProp = CompositeNavigationProp<
  BottomTabNavigationProp<AppTabParamList, 'HomeTab'>,
  NativeStackNavigationProp<RootStackParamList>
>;

const SPACE_SEGMENTS: {
  key: DocumentSpace;
  label: string;
  description: string;
}[] = [
  {
    key: '',
    label: 'ທັງໝົດ',
    description: 'ລວມເອກະສານທັງໝົດທີ່ທ່ານມີສິດເຂົ້າເຖິງໃນລະບົບ',
  },
  {
    key: 'personal',
    label: 'ສ່ວນຕົວ',
    description: 'ເອກະສານທີ່ທ່ານເປັນຜູ້ສ້າງ ແລະ ເກັບໄວ້ໃຊ້ງານສ່ວນຕົວ',
  },
  {
    key: 'department',
    label: 'ພະແນກ',
    description: 'ເອກະສານພາຍໃນພະແນກ ທີ່ສະມາຊິກໃນພະແນກຮ່ວມກັນໃຊ້',
  },
  {
    key: 'public',
    label: 'ອົງກອນ',
    description: 'ປະກາດ ແລະ ເອກະສານກາງທີ່ເປີດເຜີຍທົ່ວອົງກອນ',
  },
];

export const DashboardScreen = () => {
  const navigation = useNavigation<HomeNavProp>();
  const insets = useSafeAreaInsets();
  const { user, avatarVersion } = useAuth();

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hideMetrics, setHideMetrics] = useState(false);
  const [selectedSpace, setSelectedSpace] = useState<DocumentSpace>('');

  const loadDashboard = useCallback(async () => {
    try {
      setErrorMessage(null);
      const [summaryResult, templateResult] = await Promise.allSettled([
        dashboardApi.getSummary(),
        templatesApi.getTemplates({ page: 1 }),
      ]);

      if (summaryResult.status === 'fulfilled') {
        setSummary(summaryResult.value);
      } else {
        throw summaryResult.reason;
      }

      if (templateResult.status === 'fulfilled') {
        setTemplates((templateResult.value.results || []).slice(0, 6));
      }
    } catch (error: unknown) {
      setErrorMessage(
        extractApiErrorMessage(error, 'ບໍ່ສາມາດໂຫຼດຂໍ້ມູນໜ້າຫຼັກໄດ້')
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadDashboard();
    }, [loadDashboard])
  );

  const onRefresh = () => {
    setRefreshing(true);
    void loadDashboard();
  };

  const navigateToTab = (tabName: keyof AppTabParamList) => {
    navigation.navigate(tabName);
  };

  const navigateToStack = (
    screenName:
      | 'TemplateList'
      | 'NotificationList'
      | 'PersonalSignatures'
      | 'OrganizationStamps'
      | 'Trash'
      | 'AuditLogs'
  ) => {
    navigation.navigate(screenName);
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
        <Button title="ລອງໃໝ່" onPress={loadDashboard} />
      </View>
    );
  }

  const activeUser = summary?.user || user;
  const counts = summary?.counts;
  const isPrivilegedStamps =
    activeUser?.role === 'ceo' || activeUser?.role === 'admin';
  const canViewAuditLogs =
    activeUser?.role === 'admin' ||
    activeUser?.role === 'manager' ||
    activeUser?.role === 'ceo';

  const primaryActions: QuickActionItem[] = [
    {
      key: 'upload',
      label: 'ອັບໂຫຼດໃໝ່',
      icon: <Upload size={24} color={colors.primary} />,
      iconBgColor: colors.primaryLight,
      onPress: () => navigateToTab('UploadTab'),
    },
    {
      key: 'sign',
      label: 'ເຊັນເອກະສານ',
      icon: <PenTool size={24} color={colors.warning} />,
      iconBgColor: colors.warningLight,
      badgeCount: counts?.pendingSignatures ?? 0,
      onPress: () => navigateToTab('SignaturesTab'),
    },
    {
      key: 'templates',
      label: 'ແບບຟອມອົງກອນ',
      icon: <FolderOpen size={24} color={colors.info} />,
      iconBgColor: colors.infoLight,
      onPress: () => navigation.navigate('TemplateList'),
    },
    {
      key: 'documents',
      label: 'ຄັງເອກະສານ',
      icon: <Files size={24} color={colors.success} />,
      iconBgColor: colors.successLight,
      onPress: () => navigateToTab('DocumentsTab'),
    },
  ];

  const secondaryActions: QuickActionItem[] = [
    {
      key: 'personal-sigs',
      label: 'ລາຍເຊັນຂອງຂ້ອຍ',
      icon: <FileCheck2 size={22} color={colors.primary} />,
      iconBgColor: colors.surface,
      onPress: () => navigateToStack('PersonalSignatures'),
    },
    isPrivilegedStamps
      ? {
          key: 'stamps',
          label: 'ຕາຈຳອົງກອນ',
          icon: <Stamp size={22} color={colors.primary} />,
          iconBgColor: colors.surface,
          onPress: () => navigateToStack('OrganizationStamps'),
        }
      : {
          key: 'notifications',
          label: 'ການແຈ້ງເຕືອນ',
          icon: <Bell size={22} color={colors.warning} fill={colors.warningLight} />,
          iconBgColor: colors.surface,
          badgeCount: counts?.unreadNotifications ?? 0,
          onPress: () => navigateToStack('NotificationList'),
        },
    {
      key: 'trash',
      label: 'ຖັງຂີ້ເຫຍື້ອ',
      icon: <Trash2 size={22} color={colors.danger} />,
      iconBgColor: colors.surface,
      onPress: () => navigateToStack('Trash'),
    },
    canViewAuditLogs
      ? {
          key: 'audit',
          label: 'ປະຫວັດລະບົບ',
          icon: <History size={22} color={colors.textSecondary} />,
          iconBgColor: colors.surface,
          onPress: () => navigateToStack('AuditLogs'),
        }
      : {
          key: 'profile',
          label: 'ໂປຣໄຟລ໌',
          icon: <UserIcon size={22} color={colors.primary} />,
          iconBgColor: colors.surface,
          onPress: () => navigateToTab('ProfileTab'),
        },
  ];

  const getSpaceCount = (space: DocumentSpace): number => {
    if (!counts) return 0;
    if (space === 'personal') return counts.personalDocuments;
    if (space === 'department') return counts.departmentDocuments;
    if (space === 'public') return counts.publicDocuments;
    return counts.accessibleDocuments;
  };

  const activeSpaceInfo =
    SPACE_SEGMENTS.find((s) => s.key === selectedSpace) || SPACE_SEGMENTS[0];
  const unreadCount = counts?.unreadNotifications ?? 0;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={colors.onPrimary}
        />
      }
      showsVerticalScrollIndicator={false}
    >
      {/* Curved Royal-Blue Top Brand Header */}
      <View
        style={[
          styles.topHeader,
          { paddingTop: Math.max(insets.top, spacing.md) + spacing.xs },
        ]}
      >
        <View style={styles.headerBarRow}>
          <View style={styles.brandGroup}>
            <BrandLogo size={32} variant="inverse" />
            <Text style={styles.brandName}>SkyDocs</Text>
          </View>

          <View style={styles.headerRightActions}>
            <TouchableOpacity
              style={styles.headerIconBtn}
              onPress={() => navigateToTab('DocumentsTab')}
              accessibilityLabel="ຄົ້ນຫາເອກະສານ"
            >
              <Search size={19} color={colors.onPrimary} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.headerIconBtn}
              onPress={() => navigation.navigate('NotificationList')}
              accessibilityLabel="ການແຈ້ງເຕືອນ"
            >
              <Bell size={19} color={colors.warningSoft} fill={colors.warningSoft} />
              {unreadCount > 0 && (
                <View style={styles.headerBadge}>
                  <Text style={styles.headerBadgeText}>
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Overlapping Floating Hero Card */}
      <View style={styles.heroWrap}>
        <HeroSummaryCard
          user={activeUser}
          counts={counts}
          avatarVersion={avatarVersion}
          hideMetrics={hideMetrics}
          onToggleHideMetrics={() => setHideMetrics((prev) => !prev)}
          onRefresh={onRefresh}
          refreshing={refreshing}
          onPressDocuments={() => navigateToTab('DocumentsTab')}
          onPressPendingSignatures={() => navigateToTab('SignaturesTab')}
          onPressSentRequests={() => navigateToTab('SignaturesTab')}
        />
      </View>

      {/* Main Content Body */}
      <View style={styles.body}>
        {/* Core Quick Actions (4 columns) */}
        <View style={styles.sectionBlock}>
          <SectionHeader title="ຟັງຊັນຫຼັກ" />
          <QuickActionGrid items={primaryActions} />
        </View>

        {/* Secondary Shortcuts (4 columns) */}
        <View style={styles.sectionBlock}>
          <SectionHeader title="ເພີ່ມເຕີມ" />
          <QuickActionGrid items={secondaryActions} />
        </View>

        {/* Space Scope Segmented Switcher */}
        <View style={styles.sectionBlock}>
          <SectionHeader
            title="ພື້ນທີ່ເອກະສານ"
            actionLabel="ຄົ້ນຫາທັງໝົດ"
            onActionPress={() => navigateToTab('DocumentsTab')}
          />
          <View style={styles.spaceCard}>
            <View style={styles.segmentedTrack}>
              {SPACE_SEGMENTS.map((seg) => {
                const isActive = seg.key === selectedSpace;
                return (
                  <TouchableOpacity
                    key={seg.key || 'all'}
                    style={[styles.segmentBtn, isActive && styles.segmentBtnActive]}
                    onPress={() => setSelectedSpace(seg.key)}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        isActive && styles.segmentTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {seg.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.spaceSummaryRow}>
              <View style={styles.spaceSummaryInfo}>
                <Text style={styles.spaceCountLine}>
                  {hideMetrics ? '••' : getSpaceCount(selectedSpace)}{' '}
                  <Text style={styles.spaceCountUnit}>ສະບັບ</Text>
                </Text>
                <Text style={styles.spaceDesc}>{activeSpaceInfo.description}</Text>
              </View>
              <TouchableOpacity
                style={styles.spaceOpenBtn}
                onPress={() => navigateToTab('DocumentsTab')}
                activeOpacity={0.8}
              >
                <Text style={styles.spaceOpenBtnText}>ເປີດເບິ່ງ</Text>
                <ChevronRight size={15} color={colors.primary} />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Horizontal Templates Showcase */}
        {templates.length > 0 && (
          <View style={styles.sectionBlock}>
            <SectionHeader
              title="ແບບຟອມອົງກອນແນະນຳ"
              actionLabel="ທັງໝົດ"
              onActionPress={() => navigation.navigate('TemplateList')}
            />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.templateScroll}
            >
              {templates.map((tpl) => (
                <View key={tpl.id} style={styles.templateCard}>
                  <View style={styles.templateBadgeRow}>
                    <View style={styles.templateExtPill}>
                      <Text style={styles.templateExtText}>
                        {(tpl.fileExtension || 'DOC').toUpperCase()}
                      </Text>
                    </View>
                    <Text style={styles.templateSize}>{tpl.fileSize}</Text>
                  </View>
                  <Text style={styles.templateTitle} numberOfLines={2}>
                    {tpl.title}
                  </Text>
                  <Text style={styles.templateMeta} numberOfLines={1}>
                    {tpl.category?.name || tpl.department?.name || 'ແບບຟອມກາງອົງກອນ'}
                  </Text>
                  <TouchableOpacity
                    style={styles.templateActionBtn}
                    onPress={() => navigation.navigate('TemplateList')}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.templateActionText}>ໃຊ້ແບບຟອມນີ້</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Pending Signature Queue */}
        <View style={styles.sectionBlock}>
          <SectionHeader
            title="ລໍຖ້າຂ້ອຍເຊັນ"
            actionLabel="ເບິ່ງທັງໝົດ"
            onActionPress={() => navigateToTab('SignaturesTab')}
          />
          {summary?.pendingSignatureRequests &&
          summary.pendingSignatureRequests.length > 0 ? (
            summary.pendingSignatureRequests.map((req) => (
              <TouchableOpacity
                key={req.id}
                style={styles.pendingCard}
                onPress={() =>
                  navigation.navigate('SignPad', {
                    requestId: req.id,
                    documentTitle: req.document.title,
                    requesterName:
                      req.requester?.fullName || req.requester?.username,
                    message: req.message,
                  })
                }
                activeOpacity={0.75}
              >
                <View style={styles.pendingIconWrap}>
                  <PenTool size={18} color={colors.warning} />
                </View>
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
              <Text style={styles.emptyText}>ບໍ່ມີເອກະສານລໍຖ້າເຊັນໃນຕອນນີ້</Text>
            </View>
          )}
        </View>

        {/* Recent Documents */}
        <View style={styles.sectionBlock}>
          <SectionHeader
            title="ເອກະສານອັບເດດລ່າສຸດ"
            actionLabel="ທັງໝົດ"
            onActionPress={() => navigateToTab('DocumentsTab')}
          />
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
              <Text style={styles.emptyText}>ຍັງບໍ່ມີເອກະສານອັບເດດລ່າສຸດ</Text>
            </View>
          )}
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    paddingBottom: spacing.xl,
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
  topHeader: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.base,
    paddingBottom: 72,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  headerBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandName: {
    fontFamily: fontFamilies.latinBold,
    fontSize: 19,
    lineHeight: 24,
    color: colors.onPrimary,
    letterSpacing: 0.6,
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    backgroundColor: colors.headerTint,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  headerBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: radii.pill,
    backgroundColor: colors.danger,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  headerBadgeText: {
    fontFamily: fontFamilies.latinBold,
    fontSize: 10,
    lineHeight: 13,
    color: colors.onPrimary,
  },
  heroWrap: {
    paddingHorizontal: spacing.base,
    marginTop: -54,
  },
  body: {
    paddingHorizontal: spacing.base,
    paddingTop: spacing.lg,
    gap: spacing.lg,
  },
  sectionBlock: {
    gap: spacing.xs,
  },
  spaceCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  segmentedTrack: {
    flexDirection: 'row',
    backgroundColor: colors.background,
    borderRadius: radii.pill,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.border,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnActive: {
    backgroundColor: colors.primary,
    ...shadows.sm,
  },
  segmentText: {
    fontFamily: fontFamilies.laoMedium,
    fontSize: 12,
    lineHeight: 18,
    color: colors.textSubtle,
  },
  segmentTextActive: {
    fontFamily: fontFamilies.laoBold,
    color: colors.onPrimary,
  },
  spaceSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    gap: spacing.md,
  },
  spaceSummaryInfo: {
    flex: 1,
  },
  spaceCountLine: {
    fontFamily: fontFamilies.latinBold,
    fontSize: 22,
    lineHeight: 28,
    color: colors.textPrimary,
  },
  spaceCountUnit: {
    fontFamily: fontFamilies.laoMedium,
    fontSize: 13,
    color: colors.textSubtle,
  },
  spaceDesc: {
    ...textStyles.caption,
    color: colors.textSubtle,
    marginTop: 2,
  },
  spaceOpenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
  },
  spaceOpenBtnText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 12,
    lineHeight: 18,
    color: colors.primary,
  },
  templateScroll: {
    gap: spacing.md,
    paddingVertical: 2,
  },
  templateCard: {
    width: 212,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  templateBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  templateExtPill: {
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.sm,
  },
  templateExtText: {
    fontFamily: fontFamilies.latinBold,
    fontSize: 11,
    lineHeight: 15,
    color: colors.primary,
  },
  templateSize: {
    fontFamily: fontFamilies.latinMedium,
    fontSize: 11,
    color: colors.textMuted,
  },
  templateTitle: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textPrimary,
    minHeight: 40,
  },
  templateMeta: {
    ...textStyles.caption,
    color: colors.textSubtle,
    marginTop: 4,
    marginBottom: spacing.md,
  },
  templateActionBtn: {
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: 9,
    alignItems: 'center',
  },
  templateActionText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 13,
    lineHeight: 18,
    color: colors.onPrimary,
  },
  pendingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.xs,
    gap: spacing.md,
    ...shadows.sm,
  },
  pendingIconWrap: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.warningLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pendingContent: {
    flex: 1,
  },
  pendingTitle: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 14,
    lineHeight: 20,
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
    paddingVertical: 7,
    borderRadius: radii.md,
  },
  signChipText: {
    ...textStyles.badge,
    fontSize: 12,
    color: colors.onPrimary,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    padding: spacing.base,
    borderRadius: radii.lg,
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

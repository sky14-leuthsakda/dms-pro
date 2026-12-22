import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Search, ShieldAlert, FileText, User as UserIcon } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { Input } from '../../components/common/Input';
import { Button } from '../../components/common/Button';
import { auditApi } from '../../services/api/audit.api';
import { extractApiErrorMessage } from '../../services/api/client';
import type { AuditLogAction, AuditLogItem } from '../../types/document';
import { colors, fontFamilies, radii, spacing, textStyles } from '../../theme';

const ACTION_FILTERS: { key: string; label: string }[] = [
  { key: '', label: 'ທັງໝົດ' },
  { key: 'login', label: 'ເຂົ້າລະບົບ' },
  { key: 'logout', label: 'ອອກລະບົບ' },
  { key: 'upload', label: 'ອັບໂຫຼດ' },
  { key: 'preview', label: 'ເປີດເບິ່ງ' },
  { key: 'download', label: 'ດາວໂຫຼດ' },
  { key: 'edit', label: 'ແກ້ໄຂ' },
  { key: 'delete', label: 'ລຶບ' },
  { key: 'restore', label: 'ກູ້ຄືນ' },
  { key: 'sign', label: 'ເຊັນ' },
  { key: 'decline', label: 'ປະຕິເສດ' },
  { key: 'share', label: 'ແຊຣ໌' },
  { key: 'comment', label: 'ຄຳເຫັນ' },
];

const ACTION_LABELS: Record<string, string> = {
  login: 'ເຂົ້າລະບົບ',
  logout: 'ອອກລະບົບ',
  upload: 'ອັບໂຫຼດ',
  preview: 'ເປີດເບິ່ງ',
  download: 'ດາວໂຫຼດ',
  edit: 'ແກ້ໄຂ',
  delete: 'ລຶບ',
  restore: 'ກູ້ຄືນ',
  perm_delete: 'ລຶບຖາວອນ',
  sign: 'ເຊັນເອກະສານ',
  decline: 'ປະຕິເສດເຊັນ',
  share: 'ແຊຣ໌ເອກະສານ',
  comment: 'ສະແດງຄຳເຫັນ',
};

const getActionTone = (action: AuditLogAction) => {
  switch (action) {
    case 'delete':
    case 'perm_delete':
    case 'decline':
      return { bg: colors.dangerLight, text: colors.danger };
    case 'upload':
    case 'sign':
    case 'restore':
      return { bg: colors.successLight, text: colors.success };
    case 'edit':
      return { bg: colors.warningLight, text: colors.warning };
    case 'login':
    case 'logout':
    case 'share':
    case 'preview':
    case 'download':
      return { bg: colors.infoLight, text: colors.info };
    default:
      return { bg: colors.primaryLight, text: colors.primary };
  }
};

const formatDateTime = (isoDate: string): string => {
  try {
    const d = new Date(isoDate);
    if (Number.isNaN(d.getTime())) return isoDate;
    return d.toLocaleString('lo-LA', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return isoDate;
  }
};

export const AuditLogScreen = () => {
  const { user } = useAuth();
  const isAuthorized = ['admin', 'manager', 'ceo'].includes(user?.role || '');

  const [items, setItems] = useState<AuditLogItem[]>([]);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedAction, setSelectedAction] = useState('');
  const [loading, setLoading] = useState(isAuthorized);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const loadingMoreRef = useRef(false);
  const isReloadingRef = useRef(false);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const loadAuditLogs = useCallback(
    async (targetPage = 1, append = false) => {
      if (!isAuthorized) {
        return;
      }
      const reqSeq = ++requestSeqRef.current;
      if (append) {
        loadingMoreRef.current = true;
      } else {
        isReloadingRef.current = true;
        loadingMoreRef.current = false;
        setLoadingMore(false);
        setPage(1);
        setHasNextPage(false);
      }
      try {
        setErrorMessage(null);
        const res = await auditApi.getAuditLogs({
          search: debouncedSearch || undefined,
          action: selectedAction || undefined,
          page: targetPage,
        });
        if (reqSeq !== requestSeqRef.current) return;
        const results = res.results || [];
        setItems((prev) => {
          if (!append) {
            return results;
          }
          const seen = new Set(prev.map((x) => x.id));
          return [...prev, ...results.filter((x) => !seen.has(x.id))];
        });
        setPage(targetPage);
        setHasNextPage(Boolean(res.next));
      } catch (error: unknown) {
        if (reqSeq !== requestSeqRef.current) return;
        if (!append) {
          setItems([]);
        }
        setErrorMessage(
          extractApiErrorMessage(error, 'ບໍ່ສາມາດໂຫຼດບັນທຶກການນຳໃຊ້ລະບົບໄດ້')
        );
      } finally {
        if (reqSeq === requestSeqRef.current) {
          isReloadingRef.current = false;
          loadingMoreRef.current = false;
          setLoading(false);
          setRefreshing(false);
          setLoadingMore(false);
        }
      }
    },
    [isAuthorized, debouncedSearch, selectedAction]
  );

  useFocusEffect(
    useCallback(() => {
      if (!isAuthorized) {
        setLoading(false);
        return;
      }
      setLoading(true);
      loadAuditLogs(1, false);
    }, [isAuthorized, loadAuditLogs])
  );

  const onRefresh = () => {
    if (!isAuthorized) return;
    setRefreshing(true);
    loadAuditLogs(1, false);
  };

  const onEndReached = () => {
    if (
      loadingMoreRef.current ||
      isReloadingRef.current ||
      loadingMore ||
      !hasNextPage ||
      loading ||
      refreshing ||
      !isAuthorized
    ) {
      return;
    }
    loadingMoreRef.current = true;
    setLoadingMore(true);
    loadAuditLogs(page + 1, true);
  };

  // RBAC role guard: render Lao permission-denied card without making API calls
  if (!isAuthorized) {
    return (
      <View style={styles.deniedContainer}>
        <View style={styles.deniedCard}>
          <View style={styles.deniedIconWrap}>
            <ShieldAlert size={36} color={colors.danger} />
          </View>
          <Text style={styles.deniedTitle}>ບໍ່ມີສິດເຂົ້າເຖິງໜ້ານີ້</Text>
          <Text style={styles.deniedDesc}>
            ບັນທຶກການນຳໃຊ້ລະບົບສາມາດເຂົ້າເບິ່ງໄດ້ສະເພາະ Admin, Manager ແລະ CEO ເທົ່ານັ້ນ
          </Text>
        </View>
      </View>
    );
  }

  const renderItem = ({ item }: { item: AuditLogItem }) => {
    const tone = getActionTone(item.action);
    const actionLabel =
      item.actionDisplay || ACTION_LABELS[item.action] || item.action;
    const actorName = item.user?.fullName || item.user?.username || 'ລະບົບ';

    return (
      <View style={styles.card}>
        <View style={styles.cardTopRow}>
          <View style={[styles.actionBadge, { backgroundColor: tone.bg }]}>
            <Text style={[styles.actionBadgeText, { color: tone.text }]}>
              {actionLabel}
            </Text>
          </View>
          <Text style={styles.timeText}>{formatDateTime(item.createdAt)}</Text>
        </View>

        <Text style={styles.description}>{item.description}</Text>

        <View style={styles.metaFooter}>
          <View style={styles.metaChip}>
            <UserIcon size={13} color={colors.textSubtle} />
            <Text style={styles.metaChipText} numberOfLines={1}>
              {actorName}
            </Text>
          </View>

          {Boolean(item.documentTitle) && (
            <View style={styles.metaChip}>
              <FileText size={13} color={colors.textSubtle} />
              <Text style={styles.metaChipText} numberOfLines={1}>
                {item.documentTitle}
              </Text>
            </View>
          )}

          {Boolean(item.ipAddress) && (
            <Text style={styles.ipText}>IP: {item.ipAddress}</Text>
          )}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.searchSection}>
        <Input
          placeholder="ຄົ້ນຫາຜູ້ໃຊ້, ເອກະສານ ຫຼື ລາຍລະອຽດ..."
          value={search}
          onChangeText={setSearch}
          leftIcon={<Search size={18} color={colors.textMuted} />}
          containerStyle={styles.searchInputContainer}
        />
      </View>

      <View style={styles.filterBar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterScroll}
        >
          {ACTION_FILTERS.map((opt) => {
            const isSelected = selectedAction === opt.key;
            return (
              <TouchableOpacity
                key={opt.key || 'all'}
                style={[styles.filterChip, isSelected && styles.filterChipActive]}
                onPress={() => setSelectedAction(opt.key)}
                activeOpacity={0.75}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    isSelected && styles.filterChipTextActive,
                  ]}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : errorMessage ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{errorMessage}</Text>
          <Button
            title="ລອງໃໝ່"
            onPress={() => {
              setLoading(true);
              loadAuditLogs(1, false);
            }}
            style={styles.retryBtn}
          />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          onEndReached={onEndReached}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator
                size="small"
                color={colors.primary}
                style={styles.footerLoader}
              />
            ) : undefined
          }
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.emptyTitle}>ບໍ່ພົບບັນທຶກການນຳໃຊ້</Text>
              <Text style={styles.emptyDesc}>
                ລອງປ່ຽນຄຳຄົ້ນຫາ ຫຼື ຕົວກອງກິດຈະກຳອື່ນ
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  deniedContainer: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  deniedCard: {
    width: '100%',
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    alignItems: 'center',
  },
  deniedIconWrap: {
    width: 72,
    height: 72,
    borderRadius: radii.pill,
    backgroundColor: colors.dangerLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.base,
  },
  deniedTitle: {
    ...textStyles.h2,
    color: colors.text,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  deniedDesc: {
    ...textStyles.body,
    fontSize: 14,
    lineHeight: 22,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  searchSection: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.base,
    paddingTop: spacing.md,
  },
  searchInputContainer: {
    marginBottom: spacing.sm,
  },
  filterBar: {
    backgroundColor: colors.surface,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  filterScroll: {
    paddingHorizontal: spacing.base,
    gap: spacing.sm,
  },
  filterChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  filterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterChipText: {
    fontFamily: fontFamilies.laoMedium,
    fontSize: 12,
    lineHeight: 18,
    color: colors.textSecondary,
  },
  filterChipTextActive: {
    fontFamily: fontFamilies.laoSemiBold,
    color: colors.onPrimary,
  },
  list: {
    padding: spacing.base,
    flexGrow: 1,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  actionBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  actionBadgeText: {
    ...textStyles.badge,
  },
  timeText: {
    ...textStyles.caption,
    color: colors.textSubtle,
  },
  description: {
    ...textStyles.body,
    fontSize: 14,
    lineHeight: 22,
    color: colors.text,
    marginBottom: spacing.sm,
  },
  metaFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: '65%',
  },
  metaChipText: {
    ...textStyles.caption,
    color: colors.textSecondary,
  },
  ipText: {
    fontFamily: fontFamilies.latinRegular,
    fontSize: 11,
    lineHeight: 18,
    color: colors.textSubtle,
    marginLeft: 'auto',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  emptyTitle: {
    ...textStyles.h3,
    color: colors.text,
    textAlign: 'center',
  },
  emptyDesc: {
    ...textStyles.caption,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSubtle,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
  errorText: {
    ...textStyles.body,
    color: colors.danger,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  retryBtn: {
    minWidth: 140,
  },
  footerLoader: {
    marginVertical: spacing.md,
  },
});

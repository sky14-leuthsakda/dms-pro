import React, { useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Bell, CheckCheck } from 'lucide-react-native';
import { Button } from '../../components/common/Button';
import { notificationsApi } from '../../services/api/notifications.api';
import { extractApiErrorMessage } from '../../services/api/client';
import { showAlert } from '../../services/alertHelper';
import type { NotificationItem } from '../../types/document';
import type { RootStackParamList } from '../../navigation/types';
import { colors, fontFamilies, radii, spacing, textStyles } from '../../theme';

type NotificationNavProp = NativeStackNavigationProp<RootStackParamList, 'NotificationList'>;

const SYNC_INTERVAL_MS = 30000;

export const NotificationListScreen = () => {
  const navigation = useNavigation<NotificationNavProp>();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const loadingMoreRef = useRef(false);
  const requestSeqRef = useRef(0);

  const loadNotifications = useCallback(
    async (targetPage = 1, append = false) => {
      const seq = ++requestSeqRef.current;
      if (!append) {
        loadingMoreRef.current = false;
        setLoadingMore(false);
        setPage(1);
        setHasNextPage(false);
      }
      try {
        setErrorMessage(null);
        const res = await notificationsApi.getNotifications({
          unread: unreadOnly,
          page: targetPage,
        });
        if (seq !== requestSeqRef.current) return;
        const nextItems = res.results || [];
        setItems((prev) => {
          if (!append) return nextItems;
          const seen = new Set(prev.map((x) => x.id));
          return [...prev, ...nextItems.filter((x) => !seen.has(x.id))];
        });
        setUnreadCount(res.unreadCount ?? 0);
        setPage(targetPage);
        setHasNextPage(Boolean(res.next));
      } catch (error: unknown) {
        if (seq !== requestSeqRef.current) return;
        if (!append) {
          setItems([]);
        }
        setErrorMessage(extractApiErrorMessage(error, 'ບໍ່ສາມາດໂຫຼດການແຈ້ງເຕືອນໄດ້'));
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
          setLoadingMore(false);
          loadingMoreRef.current = false;
        }
      }
    },
    [unreadOnly]
  );

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      loadNotifications(1, false);
      const timer = setInterval(() => {
        notificationsApi
          .getNotifications({ unread: unreadOnly, page: 1 })
          .then((res) => {
            setUnreadCount(res.unreadCount ?? 0);
          })
          .catch(() => {});
      }, SYNC_INTERVAL_MS);

      return () => clearInterval(timer);
    }, [loadNotifications, unreadOnly])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadNotifications(1, false);
  };

  const onEndReached = () => {
    if (!loadingMoreRef.current && !loadingMore && hasNextPage && !loading && !refreshing) {
      loadingMoreRef.current = true;
      setLoadingMore(true);
      loadNotifications(page + 1, true);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await notificationsApi.markAllRead();
      setUnreadCount(res.unreadCount ?? 0);
      setItems((prev) =>
        unreadOnly ? [] : prev.map((n) => ({ ...n, isRead: true }))
      );
    } catch (error: unknown) {
      showAlert('ຜິດພາດ', extractApiErrorMessage(error, 'ບໍ່ສາມາດອ່ານທັງໝົດໄດ້'));
    }
  };

  const handlePressItem = async (item: NotificationItem) => {
    if (!item.isRead) {
      try {
        const res = await notificationsApi.markRead(item.id);
        setUnreadCount(res.unreadCount);
        setItems((prev) =>
          unreadOnly
            ? prev.filter((n) => n.id !== item.id)
            : prev.map((n) => (n.id === item.id ? res.notification : n))
        );
      } catch {
        // Still allow navigation even if markRead fails
      }
    }

    if (item.documentId) {
      navigation.navigate('DocumentDetail', { id: item.documentId });
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <View style={styles.filterRow}>
          <TouchableOpacity
            style={[styles.filterBtn, !unreadOnly && styles.filterBtnActive]}
            onPress={() => setUnreadOnly(false)}
          >
            <Text style={[styles.filterText, !unreadOnly && styles.filterTextActive]}>
              ທັງໝົດ
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.filterBtn, unreadOnly && styles.filterBtnActive]}
            onPress={() => setUnreadOnly(true)}
          >
            <Text style={[styles.filterText, unreadOnly && styles.filterTextActive]}>
              ຍັງບໍ່ອ່ານ ({unreadCount})
            </Text>
          </TouchableOpacity>
        </View>

        {unreadCount > 0 && (
          <TouchableOpacity style={styles.markAllBtn} onPress={handleMarkAllRead}>
            <CheckCheck size={16} color={colors.primary} />
            <Text style={styles.markAllText}>ອ່ານທັງໝົດ</Text>
          </TouchableOpacity>
        )}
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
              loadNotifications(1, false);
            }}
          />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id.toString()}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          onEndReached={onEndReached}
          onEndReachedThreshold={0.4}
          contentContainerStyle={styles.list}
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator size="small" color={colors.primary} style={styles.footerLoader} />
            ) : undefined
          }
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <View style={styles.emptyIllustration}>
                <View style={styles.emptyHaloOuter}>
                  <View style={styles.emptyHaloInner}>
                    <Bell size={46} color={colors.primary} style={styles.emptyBellShadow} />
                  </View>
                </View>
                <View style={styles.emptyDecorDotTop} />
                <View style={styles.emptyDecorDotBottom} />
              </View>

              <Text style={styles.emptyTitle}>
                {unreadOnly ? 'ອ່ານຄົບທຸກລາຍການແລ້ວ' : 'ຍັງບໍ່ມີການແຈ້ງເຕືອນ'}
              </Text>
              <Text style={styles.emptyDesc}>
                {unreadOnly
                  ? 'ທ່ານໄດ້ກວດສອບການແຈ້ງເຕືອນທັງໝົດແລ້ວ ບໍ່ມີລາຍການຄ້າງໃນຕອນນີ້'
                  : 'ເມື່ອມີຄຳຮ້ອງຂໍລາຍເຊັນ ຫຼື ການອັບເດດເອກະສານໃໝ່ ລະບົບຈະແຈ້ງເຕືອນໃຫ້ທ່ານທີ່ນີ້'}
              </Text>

              {unreadOnly && (
                <TouchableOpacity
                  style={styles.emptyActionBtn}
                  onPress={() => setUnreadOnly(false)}
                  activeOpacity={0.75}
                >
                  <Text style={styles.emptyActionText}>
                    ເບິ່ງການແຈ້ງເຕືອນທັງໝົດ
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.card, !item.isRead && styles.cardUnread]}
              onPress={() => handlePressItem(item)}
              activeOpacity={0.75}
            >
              <View style={[styles.iconBox, !item.isRead && styles.iconBoxUnread]}>
                <Bell size={18} color={item.isRead ? colors.textMuted : colors.primary} />
              </View>
              <View style={styles.cardBody}>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={styles.message}>{item.message}</Text>
                <Text style={styles.time}>
                  {new Date(item.createdAt).toLocaleString('lo-LA')}
                </Text>
              </View>
              {!item.isRead && <View style={styles.unreadDot} />}
            </TouchableOpacity>
          )}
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
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.base,
    paddingBottom: spacing.sm,
  },
  filterRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  filterBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterBtnActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSubtle,
  },
  filterTextActive: {
    color: colors.onPrimary,
  },
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: 6,
    paddingHorizontal: spacing.sm,
  },
  markAllText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 13,
    lineHeight: 20,
    color: colors.primary,
  },
  list: {
    padding: spacing.base,
    flexGrow: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
  },
  emptyIllustration: {
    width: 152,
    height: 152,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  emptyHaloOuter: {
    width: 136,
    height: 136,
    borderRadius: radii.pill,
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.border,
    opacity: 0.65,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyHaloInner: {
    width: 96,
    height: 96,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBellShadow: {
    opacity: 0.28,
  },
  emptyDecorDotTop: {
    position: 'absolute',
    top: 12,
    right: 16,
    width: 12,
    height: 12,
    borderRadius: radii.pill,
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyDecorDotBottom: {
    position: 'absolute',
    bottom: 16,
    left: 14,
    width: 9,
    height: 9,
    borderRadius: radii.pill,
    backgroundColor: colors.primaryLight,
    opacity: 0.85,
  },
  emptyTitle: {
    ...textStyles.h3,
    color: colors.textPrimary,
    textAlign: 'center',
    marginBottom: spacing.xs,
  },
  emptyDesc: {
    ...textStyles.body,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSubtle,
    textAlign: 'center',
    maxWidth: 280,
  },
  emptyActionBtn: {
    marginTop: spacing.base,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  emptyActionText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 13,
    lineHeight: 18,
    color: colors.primary,
  },
  errorText: {
    ...textStyles.body,
    fontSize: 14,
    color: colors.danger,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  footerLoader: {
    marginVertical: spacing.md,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.surface,
    padding: 14,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 10,
  },
  cardUnread: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: radii.sm,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  iconBoxUnread: {
    backgroundColor: colors.surface,
  },
  cardBody: {
    flex: 1,
  },
  title: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 14,
    lineHeight: 22,
    color: colors.textPrimary,
  },
  message: {
    ...textStyles.body,
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 2,
  },
  time: {
    ...textStyles.caption,
    fontSize: 11,
    color: colors.textSubtle,
    marginTop: 6,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
    marginTop: 6,
    marginLeft: spacing.sm,
  },
});

import React, { useCallback, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { FileText, RotateCcw, Trash2 } from 'lucide-react-native';
import { Button } from '../../components/common/Button';
import { documentsApi } from '../../services/api/documents.api';
import { extractApiErrorMessage } from '../../services/api/client';
import { showAlert, showConfirm } from '../../services/alertHelper';
import type { DocumentItem } from '../../types/document';
import { colors, fontFamilies, radii, spacing, textStyles } from '../../theme';

const formatDateTime = (isoDate: string): string => {
  try {
    const d = new Date(isoDate);
    if (Number.isNaN(d.getTime())) return isoDate;
    return d.toLocaleDateString('lo-LA', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return isoDate;
  }
};

export const TrashScreen = () => {
  const [items, setItems] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [restoringId, setRestoringId] = useState<number | null>(null);
  const loadingMoreRef = useRef(false);
  const isReloadingRef = useRef(false);
  const requestSeqRef = useRef(0);

  const loadTrash = useCallback(async (targetPage = 1, append = false) => {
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
      const res = await documentsApi.getTrashDocuments(targetPage);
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
        extractApiErrorMessage(error, 'ບໍ່ສາມາດໂຫຼດລາຍການຖັງຂີ້ເຫຍື້ອໄດ້')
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
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      loadTrash(1, false);
    }, [loadTrash])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadTrash(1, false);
  };

  const onEndReached = () => {
    if (
      loadingMoreRef.current ||
      isReloadingRef.current ||
      loadingMore ||
      !hasNextPage ||
      loading ||
      refreshing
    ) {
      return;
    }
    loadingMoreRef.current = true;
    setLoadingMore(true);
    loadTrash(page + 1, true);
  };

  const handleRestore = (item: DocumentItem) => {
    showConfirm(
      'ກູ້ຄືນເອກະສານ',
      `ທ່ານຕ້ອງການກູ້ຄືນເອກະສານ "${item.title}" ກັບຄືນສູ່ລາຍການຫຼັກຫຼືບໍ່?`,
      'ກູ້ຄືນ',
      () => {
        void (async () => {
          setRestoringId(item.id);
          try {
            await documentsApi.restoreDocument(item.id);
            setItems((prev) => prev.filter((doc) => doc.id !== item.id));
            showAlert('ສຳເລັດ', `ກູ້ຄືນເອກະສານ "${item.title}" ຮຽບຮ້ອຍແລ້ວ`);
          } catch (error: unknown) {
            showAlert(
              'ຜິດພາດ',
              extractApiErrorMessage(error, 'ບໍ່ສາມາດກູ້ຄືນເອກະສານໄດ້')
            );
          } finally {
            setRestoringId(null);
          }
        })();
      },
      false
    );
  };

  const renderItem = ({ item }: { item: DocumentItem }) => {
    const isRestoring = restoringId === item.id;
    const authorLabel = item.author?.fullName || item.author?.username || '';

    return (
      <View style={styles.card}>
        <View style={styles.cardRow}>
          <View style={styles.iconBox}>
            <FileText size={22} color={colors.textSubtle} />
          </View>
          <View style={styles.cardContent}>
            <Text style={styles.title} numberOfLines={2}>
              {item.title}
            </Text>
            <Text style={styles.meta} numberOfLines={1}>
              {item.fileExtension.toUpperCase()} • {item.fileSize}
              {authorLabel ? ` • ${authorLabel}` : ''}
            </Text>
            <Text style={styles.dateText}>
              ອັບເດດລ່າສຸດ: {formatDateTime(item.updatedAt)}
            </Text>
          </View>
        </View>

        <View style={styles.actionsRow}>
          {item.category && (
            <View style={styles.categoryBadge}>
              <Text style={styles.categoryText}>{item.category.name}</Text>
            </View>
          )}
          <TouchableOpacity
            style={styles.restoreBtn}
            onPress={() => handleRestore(item)}
            disabled={isRestoring}
            activeOpacity={0.75}
          >
            {isRestoring ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <>
                <RotateCcw size={15} color={colors.primary} />
                <Text style={styles.restoreBtnText}>ກູ້ຄືນ</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.infoBanner}>
        <Trash2 size={16} color={colors.textSecondary} />
        <Text style={styles.infoBannerText}>
          ເອກະສານທີ່ຖືກລຶບຈະສະແດງຢູ່ບ່ອນນີ້ ແລະ ສາມາດກູ້ຄືນໄດ້
        </Text>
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
              loadTrash(1, false);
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
              <Trash2 size={40} color={colors.textMuted} />
              <Text style={styles.emptyTitle}>ຖັງຂີ້ເຫຍື້ອວ່າງເປົ່າ</Text>
              <Text style={styles.emptyDesc}>
                ບໍ່ມີເອກະສານທີ່ຖືກລຶບໃນຂອບເຂດສິດຂອງທ່ານ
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
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  infoBannerText: {
    ...textStyles.caption,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSecondary,
    flex: 1,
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
  cardRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardContent: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...textStyles.bodySemiBold,
    color: colors.text,
  },
  meta: {
    ...textStyles.caption,
    color: colors.textSecondary,
  },
  dateText: {
    ...textStyles.caption,
    color: colors.textSubtle,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.sm,
  },
  categoryBadge: {
    backgroundColor: colors.background,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.sm,
  },
  categoryText: {
    ...textStyles.caption,
    color: colors.textSecondary,
  },
  restoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.md,
    marginLeft: 'auto',
  },
  restoreBtnText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 13,
    lineHeight: 20,
    color: colors.primary,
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
    marginTop: spacing.md,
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

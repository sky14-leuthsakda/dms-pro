import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  FlatList,
  StyleSheet,
  RefreshControl,
  Text,
  ActivityIndicator,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { DocumentCard } from '../../components/common/DocumentCard';
import { Input } from '../../components/common/Input';
import { Button } from '../../components/common/Button';
import { documentsApi } from '../../services/api/documents.api';
import { extractApiErrorMessage } from '../../services/api/client';
import type {
  DocumentCategory,
  DocumentItem,
  DocumentSpace,
  DocumentStatus,
  DocumentTag,
} from '../../types/document';
import type { DocumentStackParamList } from '../../navigation/types';
import { colors, fontFamilies, radii, spacing, textStyles } from '../../theme';

type DocumentListNavProp = NativeStackNavigationProp<DocumentStackParamList, 'DocumentList'>;

const SPACES: { key: DocumentSpace; label: string }[] = [
  { key: '', label: 'ທັງໝົດ' },
  { key: 'personal', label: 'ສ່ວນຕົວ' },
  { key: 'department', label: 'ພະແນກ' },
  { key: 'public', label: 'ອົງກອນ' },
];

const STATUS_FILTERS: { key: '' | DocumentStatus; label: string }[] = [
  { key: '', label: 'ທຸກສະຖານະ' },
  { key: 'draft', label: 'ສະບັບຮ່າງ' },
  { key: 'review', label: 'ລໍຖ້າກວດສອບ' },
  { key: 'approved', label: 'ອະນຸມັດແລ້ວ' },
  { key: 'archived', label: 'ເກັບມ້ຽນ' },
];

export const DocumentListScreen = () => {
  const navigation = useNavigation<DocumentListNavProp>();
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [categories, setCategories] = useState<DocumentCategory[]>([]);
  const [tags, setTags] = useState<DocumentTag[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedSpace, setSelectedSpace] = useState<DocumentSpace>('');
  const [selectedStatus, setSelectedStatus] = useState<'' | DocumentStatus>('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [selectedTagId, setSelectedTagId] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const loadingMoreRef = useRef(false);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const loadFilters = useCallback(async () => {
    const [catResult, tagResult] = await Promise.allSettled([
      documentsApi.getCategories(),
      documentsApi.getTags(),
    ]);
    if (catResult.status === 'fulfilled') {
      setCategories(Array.isArray(catResult.value) ? catResult.value : []);
    }
    if (tagResult.status === 'fulfilled') {
      setTags(Array.isArray(tagResult.value) ? tagResult.value : []);
    }
  }, []);

  const loadDocuments = useCallback(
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
        const res = await documentsApi.getDocuments({
          search: debouncedSearch || undefined,
          space: selectedSpace || undefined,
          status: selectedStatus || undefined,
          category: selectedCategoryId || undefined,
          tag: selectedTagId || undefined,
          page: targetPage,
        });
        if (seq !== requestSeqRef.current) return;
        const items = res.results || [];
        setDocuments((prev) => {
          if (!append) return items;
          const seen = new Set(prev.map((x) => x.id));
          return [...prev, ...items.filter((x) => !seen.has(x.id))];
        });
        setPage(targetPage);
        setHasNextPage(Boolean(res.next));
      } catch (error: unknown) {
        if (seq !== requestSeqRef.current) return;
        if (!append) {
          setDocuments([]);
        }
        setErrorMessage(extractApiErrorMessage(error, 'ບໍ່ສາມາດໂຫຼດລາຍການເອກະສານໄດ້'));
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
          setLoadingMore(false);
          loadingMoreRef.current = false;
        }
      }
    },
    [debouncedSearch, selectedSpace, selectedStatus, selectedCategoryId, selectedTagId]
  );

  useEffect(() => {
    void Promise.resolve().then(() => loadFilters());
  }, [loadFilters]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      loadDocuments(1, false);
    }, [loadDocuments])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadFilters();
    loadDocuments(1, false);
  };

  const onEndReached = () => {
    if (!loadingMoreRef.current && !loadingMore && hasNextPage && !loading && !refreshing) {
      loadingMoreRef.current = true;
      setLoadingMore(true);
      loadDocuments(page + 1, true);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.searchBar}>
        <Input
          placeholder="ຄົ້ນຫາເອກະສານ..."
          value={search}
          onChangeText={setSearch}
          containerStyle={styles.searchInput}
        />
      </View>

      {/* Space Tabs */}
      <View style={styles.spaceTabs}>
        {SPACES.map((space) => {
          const isActive = selectedSpace === space.key;
          return (
            <TouchableOpacity
              key={space.key || 'all'}
              style={[styles.spaceTab, isActive && styles.spaceTabActive]}
              onPress={() => setSelectedSpace(space.key)}
              activeOpacity={0.7}
            >
              <Text style={[styles.spaceTabText, isActive && styles.spaceTabTextActive]}>
                {space.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Status Filter Chips */}
      <View style={styles.chipsContainer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsScroll}
        >
          {STATUS_FILTERS.map((item) => {
            const isActive = selectedStatus === item.key;
            return (
              <TouchableOpacity
                key={item.key || 'all-status'}
                style={[styles.chip, isActive && styles.chipActive]}
                onPress={() => setSelectedStatus(item.key)}
                activeOpacity={0.7}
              >
                <Text style={[styles.chipText, isActive && styles.chipTextActive]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Category Filter Chips */}
      {categories.length > 0 && (
        <View style={styles.chipsContainer}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsScroll}
          >
            <TouchableOpacity
              style={[styles.chip, selectedCategoryId === null && styles.chipActive]}
              onPress={() => setSelectedCategoryId(null)}
              activeOpacity={0.7}
            >
              <Text style={[styles.chipText, selectedCategoryId === null && styles.chipTextActive]}>
                ໝວດໝູ່ທັງໝົດ
              </Text>
            </TouchableOpacity>
            {categories.map((cat) => {
              const isActive = selectedCategoryId === cat.id;
              return (
                <TouchableOpacity
                  key={cat.id}
                  style={[styles.chip, isActive && styles.chipActive]}
                  onPress={() => setSelectedCategoryId(isActive ? null : cat.id)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.chipText, isActive && styles.chipTextActive]}>
                    {cat.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* Tag Filter Chips */}
      {tags.length > 0 && (
        <View style={styles.chipsContainer}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsScroll}
          >
            <TouchableOpacity
              style={[styles.chip, selectedTagId === null && styles.chipActive]}
              onPress={() => setSelectedTagId(null)}
              activeOpacity={0.7}
            >
              <Text style={[styles.chipText, selectedTagId === null && styles.chipTextActive]}>
                ປ້າຍທັງໝົດ
              </Text>
            </TouchableOpacity>
            {tags.map((tag) => {
              const isActive = selectedTagId === tag.id;
              return (
                <TouchableOpacity
                  key={tag.id}
                  style={[styles.chip, isActive && styles.chipActive]}
                  onPress={() => setSelectedTagId(isActive ? null : tag.id)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.chipText, isActive && styles.chipTextActive]}>
                    #{tag.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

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
              loadDocuments(1, false);
            }}
            style={styles.retryButton}
          />
        </View>
      ) : (
        <FlatList
          data={documents}
          keyExtractor={(item) => item.id.toString()}
          renderItem={({ item }) => (
            <DocumentCard
              document={item}
              onPress={() => navigation.navigate('DocumentDetail', { id: item.id })}
            />
          )}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          onEndReached={onEndReached}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator size="small" color={colors.primary} style={styles.footerLoader} />
            ) : undefined
          }
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.emptyText}>ບໍ່ພົບເອກະສານໃນຂອບເຂດນີ້</Text>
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
  searchBar: {
    paddingHorizontal: spacing.base,
    paddingTop: spacing.md,
  },
  searchInput: {
    marginBottom: spacing.sm,
  },
  spaceTabs: {
    flexDirection: 'row',
    paddingHorizontal: spacing.base,
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  spaceTab: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  spaceTabActive: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  spaceTabText: {
    fontFamily: fontFamilies.laoMedium,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSubtle,
  },
  spaceTabTextActive: {
    fontFamily: fontFamilies.laoBold,
    color: colors.primary,
  },
  chipsContainer: {
    paddingVertical: spacing.xs,
  },
  chipsScroll: {
    paddingHorizontal: spacing.base,
    gap: spacing.sm,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    fontFamily: fontFamilies.laoMedium,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSubtle,
  },
  chipTextActive: {
    fontFamily: fontFamilies.laoSemiBold,
    color: colors.onPrimary,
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
  emptyText: {
    ...textStyles.body,
    fontSize: 14,
    color: colors.textSubtle,
    textAlign: 'center',
  },
  errorText: {
    ...textStyles.body,
    fontSize: 14,
    color: colors.danger,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  retryButton: {
    minWidth: 140,
  },
  footerLoader: {
    marginVertical: spacing.md,
  },
});

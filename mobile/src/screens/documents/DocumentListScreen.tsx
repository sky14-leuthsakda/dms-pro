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
import {
  useFocusEffect,
  useNavigation,
  type CompositeNavigationProp,
} from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ChevronDown, RotateCcw, Search } from 'lucide-react-native';
import { Button } from '../../components/common/Button';
import { DocumentCard } from '../../components/common/DocumentCard';
import {
  FilterOptionModal,
  type FilterOptionItem,
} from '../../components/common/FilterOptionModal';
import { Input } from '../../components/common/Input';
import { documentsApi } from '../../services/api/documents.api';
import { extractApiErrorMessage } from '../../services/api/client';
import type {
  DocumentCategory,
  DocumentItem,
  DocumentSpace,
  DocumentStatus,
  DocumentTag,
} from '../../types/document';
import type { AppTabParamList, RootStackParamList } from '../../navigation/types';
import {
  colors,
  fontFamilies,
  radii,
  shadows,
  spacing,
  textStyles,
} from '../../theme';

type DocumentListNavProp = CompositeNavigationProp<
  BottomTabNavigationProp<AppTabParamList, 'DocumentsTab'>,
  NativeStackNavigationProp<RootStackParamList>
>;

type ActiveFilterPicker = 'status' | 'category' | 'tag' | null;

const SPACES: { key: DocumentSpace; label: string }[] = [
  { key: '', label: 'ທັງໝົດ' },
  { key: 'personal', label: 'ສ່ວນຕົວ' },
  { key: 'department', label: 'ພະແນກ' },
  { key: 'public', label: 'ອົງກອນ' },
];

const STATUS_OPTIONS: { key: DocumentStatus; label: string }[] = [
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
  const [activePicker, setActivePicker] = useState<ActiveFilterPicker>(null);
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
        setErrorMessage(
          extractApiErrorMessage(error, 'ບໍ່ສາມາດໂຫຼດລາຍການເອກະສານໄດ້')
        );
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
          setLoadingMore(false);
          loadingMoreRef.current = false;
        }
      }
    },
    [
      debouncedSearch,
      selectedSpace,
      selectedStatus,
      selectedCategoryId,
      selectedTagId,
    ]
  );

  useEffect(() => {
    void Promise.resolve().then(() => loadFilters());
  }, [loadFilters]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void loadDocuments(1, false);
    }, [loadDocuments])
  );

  const onRefresh = () => {
    setRefreshing(true);
    void loadFilters();
    void loadDocuments(1, false);
  };

  const onEndReached = () => {
    if (
      !loadingMoreRef.current &&
      !loadingMore &&
      hasNextPage &&
      !loading &&
      !refreshing
    ) {
      loadingMoreRef.current = true;
      setLoadingMore(true);
      void loadDocuments(page + 1, true);
    }
  };

  const hasActiveFilter = Boolean(
    selectedStatus || selectedCategoryId !== null || selectedTagId !== null
  );

  const clearFilters = () => {
    setSelectedStatus('');
    setSelectedCategoryId(null);
    setSelectedTagId(null);
  };

  const activeStatusLabel =
    STATUS_OPTIONS.find((s) => s.key === selectedStatus)?.label || 'ສະຖານະ';
  const activeCategoryLabel =
    categories.find((c) => c.id === selectedCategoryId)?.name || 'ໝວດໝູ່';
  const activeTagObj = tags.find((t) => t.id === selectedTagId);
  const activeTagLabel = activeTagObj ? `#${activeTagObj.name}` : 'ປ້າຍກຳກັບ';

  const getModalConfig = (): {
    title: string;
    allLabel: string;
    options: FilterOptionItem[];
    selectedKey: string | number | null;
    onSelect: (key: string | number | null) => void;
  } => {
    if (activePicker === 'status') {
      return {
        title: 'ເລືອກສະຖານະເອກະສານ',
        allLabel: 'ທຸກສະຖານະ',
        options: STATUS_OPTIONS,
        selectedKey: selectedStatus || null,
        onSelect: (key) =>
          setSelectedStatus((key as DocumentStatus | null) || ''),
      };
    }
    if (activePicker === 'category') {
      return {
        title: 'ເລືອກໝວດໝູ່ເອກະສານ',
        allLabel: 'ທຸກໝວດໝູ່',
        options: categories.map((c) => ({ key: c.id, label: c.name })),
        selectedKey: selectedCategoryId,
        onSelect: (key) =>
          setSelectedCategoryId(typeof key === 'number' ? key : null),
      };
    }
    return {
      title: 'ເລືອກປ້າຍກຳກັບ',
      allLabel: 'ທຸກປ້າຍກຳກັບ',
      options: tags.map((t) => ({ key: t.id, label: `#${t.name}` })),
      selectedKey: selectedTagId,
      onSelect: (key) =>
        setSelectedTagId(typeof key === 'number' ? key : null),
    };
  };

  const modalConfig = getModalConfig();

  return (
    <View style={styles.container}>
      {/* Search + Segmented Space + Compact Selector Row */}
      <View style={styles.controlsHeader}>
        <Input
          placeholder="ຄົ້ນຫາເອກະສານ..."
          value={search}
          onChangeText={setSearch}
          containerStyle={styles.searchInput}
          leftIcon={<Search size={18} color={colors.textMuted} />}
        />

        {/* Space Segmented Bar */}
        <View style={styles.segmentedTrack}>
          {SPACES.map((space) => {
            const isActive = selectedSpace === space.key;
            return (
              <TouchableOpacity
                key={space.key || 'all'}
                style={[styles.segmentBtn, isActive && styles.segmentBtnActive]}
                onPress={() => setSelectedSpace(space.key)}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.segmentText,
                    isActive && styles.segmentTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {space.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Single-Line Filter Selector Bar */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.selectorRow}
        >
          <TouchableOpacity
            style={[
              styles.selectorBtn,
              Boolean(selectedStatus) && styles.selectorBtnActive,
            ]}
            onPress={() => setActivePicker('status')}
            activeOpacity={0.75}
          >
            <Text
              style={[
                styles.selectorText,
                Boolean(selectedStatus) && styles.selectorTextActive,
              ]}
              numberOfLines={1}
            >
              {activeStatusLabel}
            </Text>
            <ChevronDown
              size={15}
              color={selectedStatus ? colors.primary : colors.textSubtle}
            />
          </TouchableOpacity>

          {categories.length > 0 && (
            <TouchableOpacity
              style={[
                styles.selectorBtn,
                selectedCategoryId !== null && styles.selectorBtnActive,
              ]}
              onPress={() => setActivePicker('category')}
              activeOpacity={0.75}
            >
              <Text
                style={[
                  styles.selectorText,
                  selectedCategoryId !== null && styles.selectorTextActive,
                ]}
                numberOfLines={1}
              >
                {activeCategoryLabel}
              </Text>
              <ChevronDown
                size={15}
                color={
                  selectedCategoryId !== null
                    ? colors.primary
                    : colors.textSubtle
                }
              />
            </TouchableOpacity>
          )}

          {tags.length > 0 && (
            <TouchableOpacity
              style={[
                styles.selectorBtn,
                selectedTagId !== null && styles.selectorBtnActive,
              ]}
              onPress={() => setActivePicker('tag')}
              activeOpacity={0.75}
            >
              <Text
                style={[
                  styles.selectorText,
                  selectedTagId !== null && styles.selectorTextActive,
                ]}
                numberOfLines={1}
              >
                {activeTagLabel}
              </Text>
              <ChevronDown
                size={15}
                color={
                  selectedTagId !== null ? colors.primary : colors.textSubtle
                }
              />
            </TouchableOpacity>
          )}

          {hasActiveFilter && (
            <TouchableOpacity
              style={styles.resetBtn}
              onPress={clearFilters}
              activeOpacity={0.75}
            >
              <RotateCcw size={13} color={colors.danger} />
              <Text style={styles.resetText}>ລ້າງ</Text>
            </TouchableOpacity>
          )}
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
              void loadDocuments(1, false);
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
              onPress={() =>
                navigation.navigate('DocumentDetail', { id: item.id })
              }
            />
          )}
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
              <Text style={styles.emptyText}>ບໍ່ພົບເອກະສານໃນຂອບເຂດນີ້</Text>
            </View>
          }
        />
      )}

      <FilterOptionModal
        visible={activePicker !== null}
        title={modalConfig.title}
        allLabel={modalConfig.allLabel}
        options={modalConfig.options}
        selectedKey={modalConfig.selectedKey}
        onSelect={modalConfig.onSelect}
        onClose={() => setActivePicker(null)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  controlsHeader: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.base,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  searchInput: {
    marginBottom: 0,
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
  selectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 2,
  },
  selectorBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  selectorBtnActive: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  selectorText: {
    fontFamily: fontFamilies.laoMedium,
    fontSize: 13,
    lineHeight: 18,
    color: colors.textSecondary,
    maxWidth: 130,
  },
  selectorTextActive: {
    fontFamily: fontFamilies.laoSemiBold,
    color: colors.primary,
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.dangerLight,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  resetText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 12,
    lineHeight: 18,
    color: colors.danger,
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

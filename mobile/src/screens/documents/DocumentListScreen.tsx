import React, { useState, useEffect, useCallback } from 'react';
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
import type { DocumentCategory, DocumentItem, DocumentSpace } from '../../types/document';
import type { DocumentStackParamList } from '../../navigation/AppNavigator';
import { colors } from '../../theme/colors';

type DocumentListNavProp = NativeStackNavigationProp<DocumentStackParamList, 'DocumentList'>;

const SPACES: { key: DocumentSpace; label: string }[] = [
  { key: '', label: 'ທັງໝົດ' },
  { key: 'personal', label: 'ສ່ວນຕົວ' },
  { key: 'department', label: 'ພະແນກ' },
  { key: 'public', label: 'ອົງກອນ' },
];

export const DocumentListScreen = () => {
  const navigation = useNavigation<DocumentListNavProp>();
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [categories, setCategories] = useState<DocumentCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedSpace, setSelectedSpace] = useState<DocumentSpace>('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const loadCategories = useCallback(async () => {
    try {
      const data = await documentsApi.getCategories();
      setCategories(Array.isArray(data) ? data : []);
    } catch {
      // Categories filter remains optional if fetch fails
    }
  }, []);

  const loadDocuments = useCallback(
    async (targetPage = 1, append = false) => {
      try {
        setErrorMessage(null);
        const res = await documentsApi.getDocuments({
          search: debouncedSearch || undefined,
          space: selectedSpace || undefined,
          category: selectedCategoryId || undefined,
          page: targetPage,
        });
        const items = res.results || [];
        setDocuments((prev) => (append ? [...prev, ...items] : items));
        setPage(targetPage);
        setHasNextPage(Boolean(res.next));
      } catch (error: unknown) {
        if (!append) {
          setDocuments([]);
        }
        setErrorMessage(extractApiErrorMessage(error, 'ບໍ່ສາມາດໂຫຼດລາຍການເອກະສານໄດ້'));
      } finally {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [debouncedSearch, selectedSpace, selectedCategoryId]
  );

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      loadDocuments(1, false);
    }, [loadDocuments])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadCategories();
    loadDocuments(1, false);
  };

  const onEndReached = () => {
    if (!loadingMore && hasNextPage && !loading) {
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
          style={styles.searchInput}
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

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : errorMessage ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{errorMessage}</Text>
          <Button title="ລອງໃໝ່" onPress={() => loadDocuments(1, false)} style={styles.retryButton} />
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
            loadingMore ? <ActivityIndicator size="small" color={colors.primary} style={styles.footerLoader} /> : undefined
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
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  searchInput: {
    marginBottom: 8,
  },
  spaceTabs: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 8,
  },
  spaceTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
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
    fontSize: 13,
    fontWeight: '500',
    color: colors.textMuted,
  },
  spaceTabTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  chipsContainer: {
    paddingVertical: 4,
  },
  chipsScroll: {
    paddingHorizontal: 16,
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    fontSize: 13,
    color: colors.textMuted,
    fontWeight: '500',
  },
  chipTextActive: {
    color: colors.surface,
    fontWeight: '600',
  },
  list: {
    padding: 16,
    flexGrow: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  emptyText: {
    fontSize: 14,
    color: colors.textMuted,
    textAlign: 'center',
  },
  errorText: {
    fontSize: 14,
    color: colors.danger,
    textAlign: 'center',
    marginBottom: 12,
    lineHeight: 22,
  },
  retryButton: {
    minWidth: 140,
  },
  footerLoader: {
    marginVertical: 12,
  },
});

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { ChevronDown, Download, FolderOpen, RotateCcw, Search } from 'lucide-react-native';
import { Button } from '../../components/common/Button';
import { FilterOptionModal } from '../../components/common/FilterOptionModal';
import { Input } from '../../components/common/Input';
import { templatesApi } from '../../services/api/templates.api';
import { documentsApi } from '../../services/api/documents.api';
import { extractApiErrorMessage } from '../../services/api/client';
import { handleWebBlobAction } from '../../services/webFileHelper';
import { showAlert } from '../../services/alertHelper';
import type { DocumentCategory, DocumentTemplate } from '../../types/document';
import { colors, fontFamilies, radii, shadows, spacing, textStyles } from '../../theme';

export const TemplateListScreen = () => {
  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  const [categories, setCategories] = useState<DocumentCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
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

  useEffect(() => {
    documentsApi
      .getCategories()
      .then((list) => setCategories(Array.isArray(list) ? list : []))
      .catch(() => {});
  }, []);

  const loadTemplates = useCallback(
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
        const res = await templatesApi.getTemplates({
          search: debouncedSearch || undefined,
          category: selectedCategoryId || undefined,
          page: targetPage,
        });
        if (seq !== requestSeqRef.current) return;
        const items = res.results || [];
        setTemplates((prev) => {
          if (!append) return items;
          const seen = new Set(prev.map((x) => x.id));
          return [...prev, ...items.filter((x) => !seen.has(x.id))];
        });
        setPage(targetPage);
        setHasNextPage(Boolean(res.next));
      } catch (error: unknown) {
        if (seq !== requestSeqRef.current) return;
        if (!append) {
          setTemplates([]);
        }
        setErrorMessage(extractApiErrorMessage(error, 'ບໍ່ສາມາດໂຫຼດລາຍການແບບຟອມໄດ້'));
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
          setLoadingMore(false);
          loadingMoreRef.current = false;
        }
      }
    },
    [debouncedSearch, selectedCategoryId]
  );

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        setLoading(true);
        void loadTemplates(1, false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [loadTemplates]);

  const onRefresh = () => {
    setRefreshing(true);
    void loadTemplates(1, false);
  };

  const onEndReached = () => {
    if (!loadingMoreRef.current && !loadingMore && hasNextPage && !loading && !refreshing) {
      loadingMoreRef.current = true;
      setLoadingMore(true);
      void loadTemplates(page + 1, true);
    }
  };

  const handleDownload = async (template: DocumentTemplate) => {
    if (Platform.OS !== 'web') {
      showAlert(
        'ແຈ້ງເຕືອນ',
        'ການດາວໂຫຼດແບບຟອມໃນ Android/iOS ຕ້ອງການ expo-file-system ແລະ expo-sharing ກ່ອນ (ປະຈຸບັນຮອງຮັບເທິງ Web Browser)'
      );
      return;
    }

    setDownloadingId(template.id);
    try {
      const blob = await templatesApi.downloadTemplateBlob(template.id);
      handleWebBlobAction(blob, {
        download: true,
        fileName: template.fileName || 'template',
      });
    } catch (error: unknown) {
      showAlert('ດາວໂຫຼດບໍ່ສຳເລັດ', extractApiErrorMessage(error, 'ບໍ່ສາມາດດາວໂຫຼດແບບຟອມໄດ້'));
    } finally {
      setDownloadingId(null);
    }
  };

  const activeCategoryLabel =
    categories.find((c) => c.id === selectedCategoryId)?.name || 'ໝວດໝູ່';

  return (
    <View style={styles.container}>
      <View style={styles.controlsHeader}>
        <Input
          placeholder="ຄົ້ນຫາແບບຟອມ..."
          value={search}
          onChangeText={setSearch}
          containerStyle={styles.searchInput}
          leftIcon={<Search size={18} color={colors.textMuted} />}
        />

        {categories.length > 0 && (
          <View style={styles.selectorRow}>
            <TouchableOpacity
              style={[
                styles.selectorBtn,
                selectedCategoryId !== null && styles.selectorBtnActive,
              ]}
              onPress={() => setShowCategoryModal(true)}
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
                  selectedCategoryId !== null ? colors.primary : colors.textSubtle
                }
              />
            </TouchableOpacity>

            {selectedCategoryId !== null && (
              <TouchableOpacity
                style={styles.resetBtn}
                onPress={() => setSelectedCategoryId(null)}
                activeOpacity={0.75}
              >
                <RotateCcw size={13} color={colors.danger} />
                <Text style={styles.resetText}>ລ້າງ</Text>
              </TouchableOpacity>
            )}
          </View>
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
              void loadTemplates(1, false);
            }}
          />
        </View>
      ) : (
        <FlatList
          data={templates}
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
            <View style={styles.center}>
              <Text style={styles.emptyText}>ບໍ່ພົບແບບຟອມໃນຂອບເຂດນີ້</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <View style={styles.iconBox}>
                  <FolderOpen size={22} color={colors.primary} />
                </View>
                <View style={styles.cardInfo}>
                  <Text style={styles.title}>{item.title}</Text>
                  <Text style={styles.meta}>
                    {item.fileExtension.toUpperCase()} • {item.fileSize}
                    {item.department?.name ? ` • ${item.department.name}` : ' • ທົ່ວອົງກອນ'}
                  </Text>
                </View>
              </View>

              {Boolean(item.description) && <Text style={styles.desc}>{item.description}</Text>}

              <TouchableOpacity
                style={styles.downloadBtn}
                onPress={() => handleDownload(item)}
                disabled={downloadingId === item.id}
                activeOpacity={0.8}
              >
                {downloadingId === item.id ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <>
                    <Download size={16} color={colors.primary} />
                    <Text style={styles.downloadText}>ດາວໂຫຼດແບບຟອມ</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          )}
        />
      )}

      <FilterOptionModal
        visible={showCategoryModal}
        title="ເລືອກໝວດໝູ່ແບບຟອມ"
        allLabel="ທຸກໝວດໝູ່"
        options={categories.map((c) => ({ key: c.id, label: c.name }))}
        selectedKey={selectedCategoryId}
        onSelect={(key) =>
          setSelectedCategoryId(typeof key === 'number' ? key : null)
        }
        onClose={() => setShowCategoryModal(false)}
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
  selectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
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
    maxWidth: 180,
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
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.md,
    ...shadows.sm,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: radii.sm,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  cardInfo: {
    flex: 1,
  },
  title: {
    ...textStyles.bodySemiBold,
    color: colors.textPrimary,
  },
  meta: {
    ...textStyles.caption,
    color: colors.textSubtle,
    marginTop: 2,
  },
  desc: {
    ...textStyles.body,
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 10,
  },
  downloadBtn: {
    marginTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: 10,
    borderRadius: radii.sm,
    backgroundColor: colors.primaryLight,
  },
  downloadText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 13,
    lineHeight: 20,
    color: colors.primary,
  },
});

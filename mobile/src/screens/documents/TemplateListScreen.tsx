import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  ActivityIndicator,
  ScrollView,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { Download, FolderOpen } from 'lucide-react-native';
import { Input } from '../../components/common/Input';
import { Button } from '../../components/common/Button';
import { templatesApi } from '../../services/api/templates.api';
import { documentsApi } from '../../services/api/documents.api';
import { extractApiErrorMessage } from '../../services/api/client';
import { handleWebBlobAction } from '../../services/webFileHelper';
import { showAlert } from '../../services/alertHelper';
import type { DocumentCategory, DocumentTemplate } from '../../types/document';
import { colors } from '../../theme/colors';

export const TemplateListScreen = () => {
  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  const [categories, setCategories] = useState<DocumentCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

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

  const loadTemplates = useCallback(async () => {
    try {
      setErrorMessage(null);
      const res = await templatesApi.getTemplates({
        search: debouncedSearch || undefined,
        category: selectedCategoryId || undefined,
      });
      setTemplates(res.results || []);
    } catch (error: unknown) {
      setTemplates([]);
      setErrorMessage(extractApiErrorMessage(error, 'ບໍ່ສາມາດໂຫຼດລາຍການແບບຟອມໄດ້'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [debouncedSearch, selectedCategoryId]);

  useEffect(() => {
    setLoading(true);
    loadTemplates();
  }, [loadTemplates]);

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

  return (
    <View style={styles.container}>
      <View style={styles.searchBar}>
        <Input
          placeholder="ຄົ້ນຫາແບບຟອມ..."
          value={search}
          onChangeText={setSearch}
          style={styles.searchInput}
        />
      </View>

      {categories.length > 0 && (
        <View style={styles.chipsContainer}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
            <TouchableOpacity
              style={[styles.chip, selectedCategoryId === null && styles.chipActive]}
              onPress={() => setSelectedCategoryId(null)}
            >
              <Text style={[styles.chipText, selectedCategoryId === null && styles.chipTextActive]}>
                ທັງໝົດ
              </Text>
            </TouchableOpacity>
            {categories.map((cat) => {
              const isActive = selectedCategoryId === cat.id;
              return (
                <TouchableOpacity
                  key={cat.id}
                  style={[styles.chip, isActive && styles.chipActive]}
                  onPress={() => setSelectedCategoryId(isActive ? null : cat.id)}
                >
                  <Text style={[styles.chipText, isActive && styles.chipTextActive]}>{cat.name}</Text>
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
          <Button title="ລອງໃໝ່" onPress={loadTemplates} />
        </View>
      ) : (
        <FlatList
          data={templates}
          keyExtractor={(item) => item.id.toString()}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadTemplates();
              }}
            />
          }
          contentContainerStyle={styles.list}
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
  },
  errorText: {
    fontSize: 14,
    color: colors.danger,
    textAlign: 'center',
    marginBottom: 12,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 12,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 8,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  cardInfo: {
    flex: 1,
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
    lineHeight: 22,
  },
  meta: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 2,
  },
  desc: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 10,
    lineHeight: 20,
  },
  downloadBtn: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: colors.primaryLight,
  },
  downloadText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.primary,
  },
});

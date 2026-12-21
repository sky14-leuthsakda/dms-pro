import React, { useState, useEffect } from 'react';
import { View, FlatList, StyleSheet, RefreshControl, Text, ActivityIndicator, ScrollView, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { DocumentCard } from '../../components/common/DocumentCard';
import { Input } from '../../components/common/Input';
import { documentsApi } from '../../services/api/documents.api';
import { DocumentItem } from '../../types/document';
import { colors } from '../../theme/colors';

const CATEGORIES = [
  { id: 'all', name: 'ທັງໝົດ' },
  { id: 'minutes', name: 'ບົດບັນທຶກ' },
  { id: 'contract', name: 'ສັນຍາ' },
  { id: 'notice', name: 'ແຈ້ງການ' },
  { id: 'report', name: 'ບົດລາຍງານ' },
];

const MOCK_DOCUMENTS: DocumentItem[] = [
  {
    id: 1,
    title: 'ບົດບັນທຶກກອງປະຊຸມປະຈຳເດືອນ 12/2025',
    documentNumber: 'DOC-2025-001',
    fileSize: '1.2 MB',
    fileExtension: 'pdf',
    status: 'published',
    createdAt: '2025-12-01',
    updatedAt: '2025-12-01',
    author: { id: 1, username: 'admin', fullName: 'ຜູ້ດູແລລະບົບ' },
    category: { id: 1, name: 'ບົດບັນທຶກ', slug: 'minutes' },
  },
  {
    id: 2,
    title: 'ສັນຍາວ່າຈ້າງບໍລິການໄອທີ 2025',
    documentNumber: 'DOC-2025-002',
    fileSize: '850 KB',
    fileExtension: 'pdf',
    status: 'published',
    createdAt: '2025-12-02',
    updatedAt: '2025-12-02',
    author: { id: 2, username: 'somchai', fullName: 'ສົມຊາຍ ພອນສະຫວັນ' },
    category: { id: 2, name: 'ສັນຍາ', slug: 'contract' },
    requiresSignature: true,
  },
];

async function fetchDocumentsOrFallback(query = ''): Promise<DocumentItem[]> {
  try {
    const res = await documentsApi.getDocuments({ search: query });
    return res.results || [];
  } catch {
    // Mock data ສຳລັບ preview ເມື່ອຍັງບໍ່ທັນເປີດ backend
    return MOCK_DOCUMENTS;
  }
}

export const DocumentListScreen = () => {
  const navigation = useNavigation<any>();
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');

  const loadDocuments = async (query = '') => {
    const items = await fetchDocumentsOrFallback(query);
    setDocuments(items);
    setLoading(false);
    setRefreshing(false);
  };

  useEffect(() => {
    let active = true;
    fetchDocumentsOrFallback('').then((items) => {
      if (!active) return;
      setDocuments(items);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    loadDocuments(search);
  };

  const filteredDocuments = documents.filter((doc) => {
    if (selectedCategory === 'all') return true;
    return doc.category?.slug === selectedCategory;
  });

  return (
    <View style={styles.container}>
      <View style={styles.searchBar}>
        <Input
          placeholder="ຄົ້ນຫາເອກະສານ..."
          value={search}
          onChangeText={(txt) => {
            setSearch(txt);
            loadDocuments(txt);
          }}
          style={styles.searchInput}
        />
      </View>

      {/* Filter Buttons / Category Chips */}
      <View style={styles.chipsContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
          {CATEGORIES.map((cat) => {
            const isActive = selectedCategory === cat.id;
            return (
              <TouchableOpacity
                key={cat.id}
                style={[styles.chip, isActive && styles.chipActive]}
                onPress={() => setSelectedCategory(cat.id)}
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

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={filteredDocuments}
          keyExtractor={(item) => item.id.toString()}
          renderItem={({ item }) => (
            <DocumentCard
              document={item}
              onPress={() => navigation.navigate('DocumentDetail', { id: item.id })}
            />
          )}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text style={styles.emptyText}>ບໍ່ພົບເອກະສານ</Text>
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
    color: '#FFFFFF',
    fontWeight: '600',
  },
  list: {
    padding: 16,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 40,
  },
  emptyText: {
    fontSize: 14,
    color: colors.textMuted,
  },
});


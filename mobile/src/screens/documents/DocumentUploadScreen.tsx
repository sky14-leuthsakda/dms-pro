import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Platform,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { UploadCloud } from 'lucide-react-native';
import { Input } from '../../components/common/Input';
import { Button } from '../../components/common/Button';
import { documentsApi } from '../../services/api/documents.api';
import { extractApiErrorMessage } from '../../services/api/client';
import { showAlert } from '../../services/alertHelper';
import type { ConfidentialityLevel, DocumentCategory } from '../../types/document';
import { colors, fontFamilies, radii, spacing, textStyles } from '../../theme';

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB per PERMISSIONS_AND_SECURITY.md

const CONFIDENTIALITY_OPTIONS: { value: ConfidentialityLevel; label: string }[] = [
  { value: 'internal', label: 'ພາຍໃນພະແນກ' },
  { value: 'public', label: 'ສາທາລະນະ (ອົງກອນ)' },
  { value: 'confidential', label: 'ຄວາມລັບ' },
  { value: 'restricted', label: 'ຈຳກັດສິດ' },
];

export const DocumentUploadScreen = () => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categories, setCategories] = useState<DocumentCategory[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [confidentiality, setConfidentiality] = useState<ConfidentialityLevel>('internal');
  const [file, setFile] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    const fetchCategories = async () => {
      try {
        const list = await documentsApi.getCategories();
        setCategories(Array.isArray(list) ? list : []);
      } catch {
        // Optional category selector remains hidden when categories are empty
      }
    };
    fetchCategories();
  }, []);

  const pickFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: [
          'application/pdf',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.ms-powerpoint',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          'image/jpeg',
          'image/png',
        ],
      });
      if (!res.canceled && res.assets && res.assets.length > 0) {
        const picked = res.assets[0];
        if (picked.size && picked.size > MAX_FILE_SIZE_BYTES) {
          showAlert('ໄຟລ໌ໃຫຍ່ເກີນໄປ', 'ຂະໜາດໄຟລ໌ຕ້ອງບໍ່ເກີນ 10 MB');
          return;
        }
        setFile(picked);
      }
    } catch {
      showAlert('ຜິດພາດ', 'ບໍ່ສາມາດເລືອກໄຟລ໌ໄດ້');
    }
  };

  const handleUpload = async () => {
    if (!title.trim() || !file) {
      showAlert('ແຈ້ງເຕືອນ', 'ກະລຸນາປ້ອນຫົວຂໍ້ ແລະ ເລືອກໄຟລ໌ເອກະສານ');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('title', title.trim());
      if (description.trim()) {
        formData.append('description', description.trim());
      }
      if (selectedCategoryId !== null) {
        formData.append('category', String(selectedCategoryId));
      }
      formData.append('confidentiality', confidentiality);

      if (Platform.OS === 'web' && file.file) {
        formData.append('file', file.file);
      } else {
        formData.append('file', {
          uri: file.uri,
          name: file.name,
          type: file.mimeType || 'application/octet-stream',
        } as unknown as Blob);
      }

      await documentsApi.uploadDocument(formData);
      showAlert('ສຳເລັດ', 'ອັບໂຫຼດເອກະສານຮຽບຮ້ອຍແລ້ວ');
      setTitle('');
      setDescription('');
      setSelectedCategoryId(null);
      setConfidentiality('internal');
      setFile(null);
    } catch (error: unknown) {
      showAlert('ອັບໂຫຼດບໍ່ສຳເລັດ', extractApiErrorMessage(error, 'ບໍ່ສາມາດອັບໂຫຼດເອກະສານໄດ້'));
    } finally {
      setUploading(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Input
        label="ຫົວຂໍ້ເອກະສານ *"
        placeholder="ປ້ອນຫົວຂໍ້ເອກະສານ..."
        value={title}
        onChangeText={setTitle}
      />

      <Input
        label="ຄຳອະທິບາຍ"
        placeholder="ລາຍລະອຽດເພີ່ມເຕີມ (ຖ້າມີ)..."
        value={description}
        onChangeText={setDescription}
        multiline
      />

      {categories.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>ໝວດໝູ່</Text>
          <View style={styles.chipsRow}>
            {categories.map((cat) => {
              const isSelected = selectedCategoryId === cat.id;
              return (
                <TouchableOpacity
                  key={cat.id}
                  style={[styles.chip, isSelected && styles.chipActive]}
                  onPress={() => setSelectedCategoryId(isSelected ? null : cat.id)}
                >
                  <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>
                    {cat.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>ລະດັບການເຂົ້າເຖິງ</Text>
        <View style={styles.chipsRow}>
          {CONFIDENTIALITY_OPTIONS.map((opt) => {
            const isSelected = confidentiality === opt.value;
            return (
              <TouchableOpacity
                key={opt.value}
                style={[styles.chip, isSelected && styles.chipActive]}
                onPress={() => setConfidentiality(opt.value)}
              >
                <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <TouchableOpacity style={styles.uploadBox} onPress={pickFile} activeOpacity={0.7}>
        <UploadCloud size={36} color={colors.primary} />
        <Text style={styles.uploadText}>
          {file ? file.name : 'ກົດເພື່ອເລືອກໄຟລ໌ (PDF, Office, PNG/JPG ≤ 10MB)'}
        </Text>
      </TouchableOpacity>

      <Button
        title="ອັບໂຫຼດເອກະສານ"
        onPress={handleUpload}
        loading={uploading}
        style={styles.btn}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
  },
  section: {
    marginBottom: spacing.base,
  },
  sectionLabel: {
    fontFamily: fontFamilies.laoMedium,
    fontSize: 14,
    lineHeight: 22,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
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
  uploadBox: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderStyle: 'dashed',
    borderRadius: radii.lg,
    padding: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    marginVertical: spacing.md,
  },
  uploadText: {
    ...textStyles.body,
    fontSize: 14,
    color: colors.textSubtle,
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  btn: {
    marginTop: spacing.sm,
  },
});

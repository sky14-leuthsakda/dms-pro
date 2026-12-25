import React, { useEffect, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Platform,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import {
  Building2,
  ChevronDown,
  FileText,
  Globe,
  Lock,
  RefreshCw,
  ShieldAlert,
  UploadCloud,
  X,
} from 'lucide-react-native';
import { Button } from '../../components/common/Button';
import { FilterOptionModal } from '../../components/common/FilterOptionModal';
import { Input } from '../../components/common/Input';
import { SectionHeader } from '../../components/common/SectionHeader';
import { documentsApi } from '../../services/api/documents.api';
import { extractApiErrorMessage } from '../../services/api/client';
import { showAlert } from '../../services/alertHelper';
import type {
  ConfidentialityLevel,
  DocumentCategory,
  DocumentStatus,
} from '../../types/document';
import {
  colors,
  fontFamilies,
  radii,
  shadows,
  spacing,
  textStyles,
} from '../../theme';

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB per PERMISSIONS_AND_SECURITY.md

const CONFIDENTIALITY_CARDS: {
  value: ConfidentialityLevel;
  label: string;
  desc: string;
  renderIcon: (color: string) => React.ReactNode;
}[] = [
  {
    value: 'internal',
    label: 'ພາຍໃນພະແນກ',
    desc: 'ຄົນໃນພະແນກເຫັນໄດ້',
    renderIcon: (color) => <Building2 size={18} color={color} />,
  },
  {
    value: 'public',
    label: 'ທົ່ວອົງກອນ',
    desc: 'ທຸກຄົນໃນອົງກອນເຫັນໄດ້',
    renderIcon: (color) => <Globe size={18} color={color} />,
  },
  {
    value: 'confidential',
    label: 'ຄວາມລັບ',
    desc: 'ສະເພາະຜູ້ທີ່ກ່ຽວຂ້ອງ',
    renderIcon: (color) => <Lock size={18} color={color} />,
  },
  {
    value: 'restricted',
    label: 'ຈຳກັດສິດ',
    desc: 'ສະເພາະຜູ້ບໍລິຫານ ແລະ ຜູ້ສ້າງ',
    renderIcon: (color) => <ShieldAlert size={18} color={color} />,
  },
];

const STATUS_OPTIONS: { value: DocumentStatus; label: string }[] = [
  { value: 'approved', label: 'ພ້ອມໃຊ້' },
  { value: 'review', label: 'ສົ່ງກວດສອບ' },
  { value: 'draft', label: 'ສະບັບຮ່າງ' },
];

const formatFileSize = (bytes?: number): string => {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const getFileExtensionLabel = (name?: string): string => {
  if (!name || !name.includes('.')) return 'FILE';
  return name.split('.').pop()?.toUpperCase() || 'FILE';
};

export const DocumentUploadScreen = () => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categories, setCategories] = useState<DocumentCategory[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [docStatus, setDocStatus] = useState<DocumentStatus>('approved');
  const [confidentiality, setConfidentiality] =
    useState<ConfidentialityLevel>('internal');
  const [file, setFile] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    let active = true;
    documentsApi
      .getCategories()
      .then((list) => {
        if (active) {
          setCategories(Array.isArray(list) ? list : []);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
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
      formData.append('status', docStatus);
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
      setDocStatus('approved');
      setConfidentiality('internal');
      setFile(null);
    } catch (error: unknown) {
      showAlert(
        'ອັບໂຫຼດບໍ່ສຳເລັດ',
        extractApiErrorMessage(error, 'ບໍ່ສາມາດອັບໂຫຼດເອກະສານໄດ້')
      );
    } finally {
      setUploading(false);
    }
  };

  const selectedCategoryName =
    categories.find((c) => c.id === selectedCategoryId)?.name ||
    'ເລືອກໝວດໝູ່ເອກະສານ';
  const fileSizeText = formatFileSize(file?.size);

  return (
    <View style={styles.screen}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Card 1: Document Info & Category Selector */}
        <View style={styles.card}>
          <SectionHeader title="ຂໍ້ມູນເອກະສານ" />

          <Input
            label="ຫົວຂໍ້ເອກະສານ *"
            placeholder="ປ້ອນຫົວຂໍ້ເອກະສານ..."
            value={title}
            onChangeText={setTitle}
          />

          <Input
            label="ຄຳອະທິບາຍ"
            placeholder="ລາຍລະອຽດເພີ່ມເຕີມ ຖ້າມີ..."
            value={description}
            onChangeText={setDescription}
            multiline
            containerStyle={categories.length > 0 ? undefined : styles.lastField}
          />

          {categories.length > 0 && (
            <View>
              <Text style={styles.fieldLabel}>ໝວດໝູ່ເອກະສານ</Text>
              <TouchableOpacity
                style={[
                  styles.selectorBox,
                  selectedCategoryId !== null && styles.selectorBoxActive,
                ]}
                onPress={() => setShowCategoryModal(true)}
                activeOpacity={0.75}
              >
                <Text
                  style={[
                    styles.selectorText,
                    selectedCategoryId === null && styles.selectorPlaceholder,
                  ]}
                  numberOfLines={1}
                >
                  {selectedCategoryName}
                </Text>
                <ChevronDown size={18} color={colors.textSubtle} />
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Card 2: Access Scope & Initial Status */}
        <View style={styles.card}>
          <SectionHeader title="ຂອບເຂດການເຂົ້າເຖິງ ແລະ ສະຖານະ" />

          <Text style={styles.fieldLabel}>ລະດັບການເຂົ້າເຖິງ</Text>
          <View style={styles.accessGrid}>
            {CONFIDENTIALITY_CARDS.map((opt) => {
              const isSelected = confidentiality === opt.value;
              return (
                <TouchableOpacity
                  key={opt.value}
                  style={[styles.accessTile, isSelected && styles.accessTileActive]}
                  onPress={() => setConfidentiality(opt.value)}
                  activeOpacity={0.8}
                >
                  <View style={styles.accessHeader}>
                    <View
                      style={[
                        styles.accessIconWrap,
                        isSelected && styles.accessIconWrapActive,
                      ]}
                    >
                      {opt.renderIcon(
                        isSelected ? colors.onPrimary : colors.primary
                      )}
                    </View>
                    <Text
                      style={[
                        styles.accessLabel,
                        isSelected && styles.accessLabelActive,
                      ]}
                      numberOfLines={1}
                    >
                      {opt.label}
                    </Text>
                  </View>
                  <Text style={styles.accessDesc} numberOfLines={2}>
                    {opt.desc}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={[styles.fieldLabel, styles.statusHeading]}>
            ສະຖານະເອກະສານ
          </Text>
          <View style={styles.segmentedTrack}>
            {STATUS_OPTIONS.map((opt) => {
              const isSelected = docStatus === opt.value;
              return (
                <TouchableOpacity
                  key={opt.value}
                  style={[styles.segmentBtn, isSelected && styles.segmentBtnActive]}
                  onPress={() => setDocStatus(opt.value)}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      isSelected && styles.segmentTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Card 3: File Attachment */}
        <View style={styles.card}>
          <SectionHeader title="ໄຟລ໌ເອກະສານ" />

          {!file ? (
            <TouchableOpacity
              style={styles.uploadBox}
              onPress={pickFile}
              activeOpacity={0.75}
            >
              <View style={styles.uploadIconCircle}>
                <UploadCloud size={28} color={colors.primary} />
              </View>
              <Text style={styles.uploadTitle}>ກົດເພື່ອເລືອກໄຟລ໌ເອກະສານ</Text>
              <Text style={styles.uploadSubtitle}>
                ຮອງຮັບ PDF, Word, Excel, PowerPoint, PNG, JPG • ສູງສຸດ 10 MB
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.fileSelectedCard}>
              <View style={styles.fileTopRow}>
                <View style={styles.fileBadge}>
                  <FileText size={20} color={colors.primary} />
                  <Text style={styles.fileExtText}>
                    {getFileExtensionLabel(file.name)}
                  </Text>
                </View>

                <View style={styles.fileInfo}>
                  <Text style={styles.fileName} numberOfLines={2}>
                    {file.name}
                  </Text>
                  {Boolean(fileSizeText) && (
                    <Text style={styles.fileMeta}>{fileSizeText}</Text>
                  )}
                </View>

                <TouchableOpacity
                  style={styles.removeFileBtn}
                  onPress={() => setFile(null)}
                  accessibilityLabel="ລຶບໄຟລ໌ທີ່ເລືອກ"
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <X size={16} color={colors.danger} />
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={styles.replaceFileBtn}
                onPress={pickFile}
                activeOpacity={0.75}
              >
                <RefreshCw size={14} color={colors.primary} />
                <Text style={styles.replaceFileText}>ປ່ຽນໄຟລ໌ອື່ນ</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        <Button
          title="ອັບໂຫຼດເອກະສານ"
          onPress={handleUpload}
          loading={uploading}
          style={styles.submitBtn}
        />
      </ScrollView>

      <FilterOptionModal
        visible={showCategoryModal}
        title="ເລືອກໝວດໝູ່ເອກະສານ"
        allLabel="ບໍ່ລະບຸໝວດໝູ່"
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
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    flex: 1,
  },
  content: {
    padding: spacing.base,
    paddingBottom: spacing.xxl,
    gap: spacing.base,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.base,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  lastField: {
    marginBottom: 0,
  },
  fieldLabel: {
    fontFamily: fontFamilies.laoMedium,
    fontSize: 14,
    lineHeight: 22,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  selectorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: spacing.sm,
  },
  selectorBoxActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  selectorText: {
    fontFamily: fontFamilies.laoMedium,
    fontSize: 15,
    lineHeight: 22,
    color: colors.textPrimary,
    flex: 1,
  },
  selectorPlaceholder: {
    color: colors.textMuted,
  },
  accessGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  accessTile: {
    width: '48.5%',
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  accessTileActive: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  accessHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: 4,
  },
  accessIconWrap: {
    width: 30,
    height: 30,
    borderRadius: radii.sm,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accessIconWrapActive: {
    backgroundColor: colors.primary,
  },
  accessLabel: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 13,
    lineHeight: 19,
    color: colors.textPrimary,
    flex: 1,
  },
  accessLabelActive: {
    color: colors.primary,
  },
  accessDesc: {
    ...textStyles.caption,
    fontSize: 11,
    lineHeight: 16,
    color: colors.textSubtle,
  },
  statusHeading: {
    marginTop: spacing.base,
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
    paddingVertical: 8,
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
  uploadBox: {
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderStyle: 'dashed',
    borderRadius: radii.lg,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.base,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
  },
  uploadIconCircle: {
    width: 54,
    height: 54,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
    ...shadows.sm,
  },
  uploadTitle: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 14,
    lineHeight: 22,
    color: colors.primary,
    textAlign: 'center',
  },
  uploadSubtitle: {
    ...textStyles.caption,
    fontSize: 12,
    lineHeight: 18,
    color: colors.textSubtle,
    textAlign: 'center',
    marginTop: 4,
  },
  fileSelectedCard: {
    backgroundColor: colors.background,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.md,
  },
  fileTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  fileBadge: {
    width: 48,
    height: 48,
    borderRadius: radii.md,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileExtText: {
    fontFamily: fontFamilies.latinBold,
    fontSize: 9,
    lineHeight: 12,
    color: colors.primary,
    marginTop: 1,
  },
  fileInfo: {
    flex: 1,
  },
  fileName: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textPrimary,
  },
  fileMeta: {
    ...textStyles.caption,
    color: colors.textSubtle,
    marginTop: 2,
  },
  removeFileBtn: {
    width: 30,
    height: 30,
    borderRadius: radii.pill,
    backgroundColor: colors.dangerLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  replaceFileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  replaceFileText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 13,
    lineHeight: 18,
    color: colors.primary,
  },
  submitBtn: {
    height: 50,
    borderRadius: radii.md,
  },
});

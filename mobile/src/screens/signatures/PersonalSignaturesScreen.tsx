import React, { useCallback, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Modal,
  ScrollView,
  Switch,
  Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as DocumentPicker from 'expo-document-picker';
import {
  PenTool,
  Plus,
  Pencil,
  Trash2,
  Check,
  Upload,
  X,
} from 'lucide-react-native';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { ProtectedImage } from '../../components/common/ProtectedImage';
import { signaturesApi } from '../../services/api/signatures.api';
import { extractApiErrorMessage } from '../../services/api/client';
import { showAlert, showConfirm } from '../../services/alertHelper';
import type { PersonalSignature } from '../../types/document';
import { colors, fontFamilies, radii, spacing, textStyles } from '../../theme';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_MIME = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
const ALLOWED_IMAGE_EXT = /\.(png|jpe?g|webp)$/i;

const isValidImageAsset = (asset: DocumentPicker.DocumentPickerAsset): boolean => {
  if (asset.mimeType && ALLOWED_IMAGE_MIME.includes(asset.mimeType.toLowerCase())) {
    return true;
  }
  return Boolean(asset.name && ALLOWED_IMAGE_EXT.test(asset.name));
};

export const PersonalSignaturesScreen = () => {
  const [items, setItems] = useState<PersonalSignature[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [mutatingId, setMutatingId] = useState<number | null>(null);
  const loadingMoreRef = useRef(false);
  const isReloadingRef = useRef(false);
  const requestSeqRef = useRef(0);

  // Create / Edit modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [editingItem, setEditingItem] = useState<PersonalSignature | null>(null);
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const [inputMode, setInputMode] = useState<'upload' | 'dataUrl'>('upload');
  const [imageAsset, setImageAsset] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [signatureDataUrl, setSignatureDataUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadSignatures = useCallback(async (targetPage = 1, append = false) => {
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
      const res = await signaturesApi.getPersonalSignatures(targetPage);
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
        extractApiErrorMessage(error, 'ບໍ່ສາມາດໂຫຼດລາຍການລາຍເຊັນສ່ວນຕົວໄດ້')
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
      loadSignatures(1, false);
    }, [loadSignatures])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadSignatures(1, false);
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
    loadSignatures(page + 1, true);
  };

  const openCreateModal = () => {
    setEditingItem(null);
    setName('');
    setTitle('');
    setIsDefault(items.length === 0);
    setInputMode('upload');
    setImageAsset(null);
    setSignatureDataUrl('');
    setFormError(null);
    setModalVisible(true);
  };

  const openEditModal = (item: PersonalSignature) => {
    setEditingItem(item);
    setName(item.name);
    setTitle(item.title || '');
    setIsDefault(Boolean(item.isDefault));
    setInputMode('upload');
    setImageAsset(null);
    setSignatureDataUrl('');
    setFormError(null);
    setModalVisible(true);
  };

  const handlePickImage = async () => {
    setFormError(null);
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['image/png', 'image/jpeg', 'image/webp'],
      });
      if (res.canceled || !res.assets || res.assets.length === 0) {
        return;
      }

      const asset = res.assets[0];
      if (!isValidImageAsset(asset)) {
        setFormError('ຮອງຮັບສະເພາະໄຟລ໌ຮູບພາບ PNG, JPEG ຫຼື WEBP ເທົ່ານັ້ນ');
        return;
      }
      if (asset.size && asset.size > MAX_IMAGE_BYTES) {
        setFormError('ຂະໜາດຮູບລາຍເຊັນຕ້ອງບໍ່ເກີນ 5 MB');
        return;
      }
      setImageAsset(asset);
    } catch {
      setFormError('ບໍ່ສາມາດເລືອກໄຟລ໌ຮູບພາບໄດ້');
    }
  };

  const handleSave = async () => {
    setFormError(null);
    const trimmedName = name.trim();
    const trimmedTitle = title.trim();
    const trimmedDataUrl = signatureDataUrl.trim();

    if (!trimmedName) {
      setFormError('ກະລຸນາປ້ອນຊື່ລາຍເຊັນ');
      return;
    }

    if (!editingItem) {
      if (inputMode === 'upload' && !imageAsset) {
        setFormError('ກະລຸນາເລືອກຮູບພາບລາຍເຊັນ (PNG/JPEG/WEBP)');
        return;
      }
      if (inputMode === 'dataUrl' && !trimmedDataUrl) {
        setFormError('ກະລຸນາປ້ອນຂໍ້ມູນຮູບລາຍເຊັນແບບ Base64 Data URL');
        return;
      }
    }

    setSaving(true);
    try {
      if (inputMode === 'upload' && imageAsset) {
        const formData = new FormData();
        formData.append('name', trimmedName);
        formData.append('title', trimmedTitle);
        formData.append('isDefault', isDefault ? 'true' : 'false');

        if (Platform.OS === 'web' && imageAsset.file) {
          formData.append('image', imageAsset.file);
        } else {
          formData.append('image', {
            uri: imageAsset.uri,
            name: imageAsset.name || 'signature.png',
            type: imageAsset.mimeType || 'image/png',
          } as unknown as Blob);
        }

        if (editingItem) {
          await signaturesApi.updatePersonalSignature(editingItem.id, formData);
        } else {
          await signaturesApi.createPersonalSignature(formData);
        }
      } else if (inputMode === 'dataUrl' && trimmedDataUrl) {
        if (editingItem) {
          await signaturesApi.updatePersonalSignature(editingItem.id, {
            name: trimmedName,
            title: trimmedTitle,
            isDefault,
            signatureDataUrl: trimmedDataUrl,
          });
        } else {
          await signaturesApi.createPersonalSignature({
            name: trimmedName,
            title: trimmedTitle,
            isDefault,
            signatureDataUrl: trimmedDataUrl,
          });
        }
      } else if (editingItem) {
        // Metadata-only update without replacing existing image
        await signaturesApi.updatePersonalSignature(editingItem.id, {
          name: trimmedName,
          title: trimmedTitle,
          isDefault,
        });
      }

      setModalVisible(false);
      await loadSignatures(1, false);
      showAlert(
        'ສຳເລັດ',
        editingItem ? 'ອັບເດດລາຍເຊັນສ່ວນຕົວແລ້ວ' : 'ເພີ່ມລາຍເຊັນສ່ວນຕົວສຳເລັດແລ້ວ'
      );
    } catch (error: unknown) {
      setFormError(extractApiErrorMessage(error, 'ບໍ່ສາມາດບັນທຶກລາຍເຊັນໄດ້'));
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (item: PersonalSignature) => {
    setMutatingId(item.id);
    try {
      await signaturesApi.updatePersonalSignature(item.id, { isDefault: true });
      await loadSignatures(1, false);
    } catch (error: unknown) {
      showAlert('ຜິດພາດ', extractApiErrorMessage(error, 'ບໍ່ສາມາດຕັ້ງເປັນຄ່າເລີ່ມຕົ້ນໄດ້'));
    } finally {
      setMutatingId(null);
    }
  };

  const handleDelete = (item: PersonalSignature) => {
    showConfirm(
      'ລຶບລາຍເຊັນສ່ວນຕົວ',
      `ທ່ານຕ້ອງການລຶບລາຍເຊັນ "${item.name}" ຫຼື ບໍ່?`,
      'ລຶບ',
      () => {
        void (async () => {
          setMutatingId(item.id);
          try {
            await signaturesApi.deletePersonalSignature(item.id);
            await loadSignatures(1, false);
            showAlert('ສຳເລັດ', 'ລຶບລາຍເຊັນສ່ວນຕົວແລ້ວ');
          } catch (error: unknown) {
            showAlert('ຜິດພາດ', extractApiErrorMessage(error, 'ບໍ່ສາມາດລຶບລາຍເຊັນໄດ້'));
          } finally {
            setMutatingId(null);
          }
        })();
      },
      true,
      'trash'
    );
  };

  const renderItem = ({ item }: { item: PersonalSignature }) => {
    const isMutating = mutatingId === item.id;
    return (
      <View style={styles.card}>
        <View style={styles.previewBox}>
          <ProtectedImage
            uri={item.imageUrl}
            refreshKey={item.updatedAt}
            resizeMode="contain"
            style={styles.previewImage}
            containerStyle={styles.previewInner}
            fallback={<PenTool size={26} color={colors.textMuted} />}
          />
        </View>

        <View style={styles.cardBody}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardTitle} numberOfLines={1}>
              {item.name}
            </Text>
            {item.isDefault && (
              <View style={styles.defaultBadge}>
                <Check size={12} color={colors.success} />
                <Text style={styles.defaultBadgeText}>ຄ່າເລີ່ມຕົ້ນ</Text>
              </View>
            )}
          </View>

          {Boolean(item.title) && (
            <Text style={styles.cardSub} numberOfLines={1}>
              {item.title}
            </Text>
          )}

          <View style={styles.cardActions}>
            {!item.isDefault && (
              <TouchableOpacity
                style={styles.actionChipPrimary}
                onPress={() => handleSetDefault(item)}
                disabled={isMutating}
              >
                <Check size={14} color={colors.primary} />
                <Text style={styles.actionChipPrimaryText}>ຕັ້ງເປັນຄ່າເລີ່ມຕົ້ນ</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={styles.actionChip}
              onPress={() => openEditModal(item)}
              disabled={isMutating}
            >
              <Pencil size={14} color={colors.textSecondary} />
              <Text style={styles.actionChipText}>ແກ້ໄຂ</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionChipDanger}
              onPress={() => handleDelete(item)}
              disabled={isMutating}
            >
              <Trash2 size={14} color={colors.danger} />
              <Text style={styles.actionChipDangerText}>ລຶບ</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <Text style={styles.headerDesc}>ຈັດການຮູບພາບລາຍເຊັນສ່ວນຕົວຂອງທ່ານ</Text>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={openCreateModal}
          activeOpacity={0.8}
        >
          <Plus size={18} color={colors.onPrimary} />
          <Text style={styles.addBtnText}>ເພີ່ມລາຍເຊັນ</Text>
        </TouchableOpacity>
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
              loadSignatures(1, false);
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
              <PenTool size={40} color={colors.textMuted} />
              <Text style={styles.emptyTitle}>ຍັງບໍ່ມີລາຍເຊັນສ່ວນຕົວ</Text>
              <Text style={styles.emptyDesc}>
                ກົດປຸ່ມ &ldquo;ເພີ່ມລາຍເຊັນ&rdquo; ເພື່ອອັບໂຫຼດລາຍເຊັນໃໝ່
              </Text>
            </View>
          }
        />
      )}

      {/* Create / Edit Modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalOverlayBg} />
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingItem ? 'ແກ້ໄຂລາຍເຊັນສ່ວນຕົວ' : 'ເພີ່ມລາຍເຊັນສ່ວນຕົວ'}
              </Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <X size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled">
              {Boolean(formError) && (
                <View style={styles.errorBanner}>
                  <Text style={styles.errorBannerText}>{formError}</Text>
                </View>
              )}

              <Input
                label="ຊື່ລາຍເຊັນ *"
                placeholder="ເຊັ່ນ: ລາຍເຊັນທາງການ"
                value={name}
                onChangeText={setName}
              />

              <Input
                label="ຕຳແໜ່ງປະກອບລາຍເຊັນ (ຖ້າມີ)"
                placeholder="ເຊັ່ນ: ຫົວໜ້າພະແນກ"
                value={title}
                onChangeText={setTitle}
              />

              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>ຕັ້ງເປັນລາຍເຊັນຄ່າເລີ່ມຕົ້ນ</Text>
                <Switch
                  value={isDefault}
                  onValueChange={setIsDefault}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor={colors.surface}
                />
              </View>

              <Text style={styles.inputGroupLabel}>
                {editingItem
                  ? 'ປ່ຽນຮູບລາຍເຊັນ (ປ່ອຍວ່າງຫາກຕ້ອງການໃຊ້ຮູບເດີມ)'
                  : 'ຮູບແບບການນຳເຂົ້າລາຍເຊັນ *'}
              </Text>

              <View style={styles.modeRow}>
                <TouchableOpacity
                  style={[
                    styles.modeChip,
                    inputMode === 'upload' && styles.modeChipActive,
                  ]}
                  onPress={() => setInputMode('upload')}
                >
                  <Text
                    style={[
                      styles.modeChipText,
                      inputMode === 'upload' && styles.modeChipTextActive,
                    ]}
                  >
                    ອັບໂຫຼດໄຟລ໌ຮູບ
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.modeChip,
                    inputMode === 'dataUrl' && styles.modeChipActive,
                  ]}
                  onPress={() => setInputMode('dataUrl')}
                >
                  <Text
                    style={[
                      styles.modeChipText,
                      inputMode === 'dataUrl' && styles.modeChipTextActive,
                    ]}
                  >
                    ປ້ອນ Data URL
                  </Text>
                </TouchableOpacity>
              </View>

              {inputMode === 'upload' ? (
                <TouchableOpacity
                  style={styles.uploadBox}
                  onPress={handlePickImage}
                  activeOpacity={0.75}
                >
                  <Upload size={22} color={colors.primary} />
                  <Text style={styles.uploadBoxText}>
                    {imageAsset
                      ? `ເລືອກແລ້ວ: ${imageAsset.name}`
                      : 'ເລືອກຮູບ PNG, JPEG ຫຼື WEBP (≤ 5 MB)'}
                  </Text>
                </TouchableOpacity>
              ) : (
                <Input
                  label="ຂໍ້ມູນ Data URL (Base64)"
                  placeholder="data:image/png;base64,..."
                  value={signatureDataUrl}
                  onChangeText={setSignatureDataUrl}
                  autoCapitalize="none"
                  multiline
                />
              )}

              <View style={styles.modalActions}>
                <Button
                  title="ຍົກເລີກ"
                  variant="outline"
                  onPress={() => setModalVisible(false)}
                  style={styles.flexBtn}
                />
                <Button
                  title={editingItem ? 'ບັນທຶກການແກ້ໄຂ' : 'ບັນທຶກລາຍເຊັນ'}
                  onPress={handleSave}
                  loading={saving}
                  style={styles.flexBtn}
                />
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  headerDesc: {
    ...textStyles.caption,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSecondary,
    flex: 1,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
  },
  addBtnText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 13,
    lineHeight: 20,
    color: colors.onPrimary,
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
  previewBox: {
    height: 96,
    backgroundColor: colors.background,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.md,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewInner: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewImage: {
    width: '90%',
    height: '85%',
  },
  cardBody: {
    gap: spacing.xs,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cardTitle: {
    ...textStyles.bodySemiBold,
    color: colors.text,
    flex: 1,
  },
  cardSub: {
    ...textStyles.caption,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSecondary,
  },
  defaultBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.successLight,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  defaultBadgeText: {
    ...textStyles.badge,
    color: colors.success,
  },
  cardActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  actionChipPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.md,
  },
  actionChipPrimaryText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 12,
    lineHeight: 18,
    color: colors.primary,
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.md,
  },
  actionChipText: {
    fontFamily: fontFamilies.laoMedium,
    fontSize: 12,
    lineHeight: 18,
    color: colors.textSecondary,
  },
  actionChipDanger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.dangerLight,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.md,
  },
  actionChipDangerText: {
    fontFamily: fontFamilies.laoMedium,
    fontSize: 12,
    lineHeight: 18,
    color: colors.danger,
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
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalOverlayBg: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.text,
    opacity: 0.45,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    padding: spacing.lg,
    maxHeight: '88%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.base,
  },
  modalTitle: {
    ...textStyles.h3,
    color: colors.text,
  },
  errorBanner: {
    backgroundColor: colors.dangerLight,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radii.sm,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  errorBannerText: {
    ...textStyles.caption,
    fontSize: 13,
    lineHeight: 20,
    color: colors.danger,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
  },
  switchLabel: {
    ...textStyles.bodyMedium,
    fontSize: 14,
    lineHeight: 22,
    color: colors.text,
  },
  inputGroupLabel: {
    fontFamily: fontFamilies.laoMedium,
    fontSize: 14,
    lineHeight: 22,
    color: colors.text,
    marginBottom: spacing.sm,
  },
  modeRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  modeChip: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    alignItems: 'center',
  },
  modeChipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  modeChipText: {
    fontFamily: fontFamilies.laoMedium,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSecondary,
  },
  modeChipTextActive: {
    fontFamily: fontFamilies.laoSemiBold,
    color: colors.primary,
  },
  uploadBox: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.primary,
    borderRadius: radii.md,
    backgroundColor: colors.primaryLight,
    padding: spacing.base,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    marginBottom: spacing.base,
  },
  uploadBoxText: {
    ...textStyles.caption,
    fontSize: 13,
    lineHeight: 20,
    color: colors.primaryDark,
    textAlign: 'center',
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
    marginBottom: spacing.base,
  },
  flexBtn: {
    flex: 1,
  },
});

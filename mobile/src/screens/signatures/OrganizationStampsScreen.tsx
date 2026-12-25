import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  Pencil,
  Plus,
  RotateCcw,
  ShieldAlert,
  Stamp,
  Trash2,
  Upload,
  X,
} from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/common/Button';
import { FilterOptionModal } from '../../components/common/FilterOptionModal';
import { Input } from '../../components/common/Input';
import { ProtectedImage } from '../../components/common/ProtectedImage';
import { signaturesApi } from '../../services/api/signatures.api';
import { extractApiErrorMessage } from '../../services/api/client';
import { showAlert, showConfirm } from '../../services/alertHelper';
import type { OrganizationStamp } from '../../types/document';
import {
  colors,
  fontFamilies,
  radii,
  shadows,
  spacing,
  textStyles,
} from '../../theme';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_MIME = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
const ALLOWED_IMAGE_EXT = /\.(png|jpe?g|webp)$/i;

type StampTypeFilter = 'all' | 'company' | 'department';
type ActiveFilter = 'all' | '1' | '0';

interface KnownDepartment {
  id: number;
  name: string;
}

const STAMP_TYPE_SEGMENTS: { key: StampTypeFilter; label: string }[] = [
  { key: 'all', label: 'ທັງໝົດ' },
  { key: 'company', label: 'ຕາຈຳບໍລິສັດ' },
  { key: 'department', label: 'ຕາຈຳພະແນກ' },
];

const STATUS_OPTIONS: { key: string; label: string }[] = [
  { key: '1', label: 'ກຳລັງໃຊ້ງານ' },
  { key: '0', label: 'ປິດໃຊ້ງານ' },
];

const isValidImageAsset = (asset: DocumentPicker.DocumentPickerAsset): boolean => {
  if (asset.mimeType && ALLOWED_IMAGE_MIME.includes(asset.mimeType.toLowerCase())) {
    return true;
  }
  return Boolean(asset.name && ALLOWED_IMAGE_EXT.test(asset.name));
};

export const OrganizationStampsScreen = () => {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const isPrivilegedRole = user?.role === 'ceo' || user?.role === 'admin';

  const [stamps, setStamps] = useState<OrganizationStamp[]>([]);
  const [knownDepartments, setKnownDepartments] = useState<KnownDepartment[]>([]);
  const [stampTypeFilter, setStampTypeFilter] = useState<StampTypeFilter>('all');
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>('all');
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [loading, setLoading] = useState(isPrivilegedRole);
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
  const [editingItem, setEditingItem] = useState<OrganizationStamp | null>(null);
  const [name, setName] = useState('');
  const [stampType, setStampType] = useState<'company' | 'department'>('company');
  const [departmentIdText, setDepartmentIdText] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [imageAsset, setImageAsset] =
    useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [previewStage, setPreviewStage] = useState<
    'idle' | 'extracting' | 'ready' | 'error'
  >('idle');
  const [previewError, setPreviewError] = useState<string | null>(null);
  const previewSeqRef = useRef(0);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const mergeKnownDepartments = useCallback((items: OrganizationStamp[]) => {
    setKnownDepartments((prev) => {
      const map = new Map<number, string>();
      prev.forEach((d) => map.set(d.id, d.name));
      items.forEach((s) => {
        if (typeof s.department === 'number' && s.department > 0) {
          map.set(s.department, s.departmentName || `ພະແນກ #${s.department}`);
        }
      });
      return Array.from(map.entries()).map(([id, deptName]) => ({
        id,
        name: deptName,
      }));
    });
  }, []);

  const loadStamps = useCallback(
    async (targetPage = 1, append = false) => {
      if (!isPrivilegedRole) {
        return;
      }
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
        const res = await signaturesApi.getAllStamps({
          stamp_type: stampTypeFilter === 'all' ? undefined : stampTypeFilter,
          active: activeFilter === 'all' ? undefined : activeFilter,
          page: targetPage,
        });
        if (reqSeq !== requestSeqRef.current) return;
        const results = res.results || [];
        mergeKnownDepartments(results);
        setStamps((prev) => {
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
          setStamps([]);
        }
        setErrorMessage(
          extractApiErrorMessage(error, 'ບໍ່ສາມາດໂຫຼດລາຍການຕາຈຳອົງກອນໄດ້')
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
    },
    [isPrivilegedRole, stampTypeFilter, activeFilter, mergeKnownDepartments]
  );

  useFocusEffect(
    useCallback(() => {
      if (!isPrivilegedRole) {
        setLoading(false);
        return;
      }
      setLoading(true);
      void loadStamps(1, false);
    }, [isPrivilegedRole, loadStamps])
  );

  const onRefresh = () => {
    if (!isPrivilegedRole) return;
    setRefreshing(true);
    void loadStamps(1, false);
  };

  const onEndReached = () => {
    if (
      loadingMoreRef.current ||
      isReloadingRef.current ||
      loadingMore ||
      !hasNextPage ||
      loading ||
      refreshing ||
      !isPrivilegedRole
    ) {
      return;
    }
    loadingMoreRef.current = true;
    setLoadingMore(true);
    void loadStamps(page + 1, true);
  };

  const openCreateModal = () => {
    previewSeqRef.current += 1;
    setEditingItem(null);
    setName('');
    setStampType('company');
    setDepartmentIdText('');
    setIsActive(true);
    setImageAsset(null);
    setPreviewDataUrl(null);
    setPreviewStage('idle');
    setPreviewError(null);
    setFormError(null);
    setModalVisible(true);
  };

  const openEditModal = (item: OrganizationStamp) => {
    previewSeqRef.current += 1;
    setEditingItem(item);
    setName(item.name);
    setStampType(item.stampType);
    setDepartmentIdText(item.department ? String(item.department) : '');
    setIsActive(Boolean(item.isActive));
    setImageAsset(null);
    setPreviewDataUrl(null);
    setPreviewStage('idle');
    setPreviewError(null);
    setFormError(null);
    setModalVisible(true);
  };

  const closeModal = () => {
    previewSeqRef.current += 1;
    setModalVisible(false);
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
        setFormError('ຂະໜາດຮູບຕາຈຳຕ້ອງບໍ່ເກີນ 5 MB');
        return;
      }

      const seq = ++previewSeqRef.current;
      setImageAsset(asset);
      setPreviewDataUrl(null);
      setPreviewError(null);
      setPreviewStage('extracting');

      const previewFormData = new FormData();
      if (Platform.OS === 'web' && asset.file) {
        previewFormData.append('image', asset.file);
      } else {
        previewFormData.append('image', {
          uri: asset.uri,
          name: asset.name || 'stamp.png',
          type: asset.mimeType || 'image/png',
        } as unknown as Blob);
      }

      try {
        const previewRes = await signaturesApi.previewStampImage(previewFormData);
        if (seq !== previewSeqRef.current) return;
        setPreviewDataUrl(previewRes.previewDataUrl);
        setPreviewStage('ready');
      } catch (err: unknown) {
        if (seq !== previewSeqRef.current) return;
        setPreviewStage('error');
        setPreviewError(
          extractApiErrorMessage(err, 'ບໍ່ສາມາດຄັດແຍກຕາປະທັບຈາກຮູບນີ້ໄດ້')
        );
      }
    } catch {
      setFormError('ບໍ່ສາມາດເລືອກໄຟລ໌ຮູບພາບໄດ້');
    }
  };

  const handleSave = async () => {
    setFormError(null);
    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError('ກະລຸນາປ້ອນຊື່ຕາຈຳ');
      return;
    }

    let parsedDeptId: number | null = null;
    if (stampType === 'department') {
      const numeric = Number(departmentIdText.trim());
      if (!departmentIdText.trim() || !Number.isInteger(numeric) || numeric <= 0) {
        setFormError('ກະລຸນາເລືອກ ຫຼື ປ້ອນລະຫັດພະແນກໃຫ້ຖືກຕ້ອງ');
        return;
      }
      parsedDeptId = numeric;
    }

    if (!editingItem && !imageAsset) {
      setFormError('ກະລຸນາເລືອກຮູບພາບຕາຈຳ PNG, JPEG ຫຼື WEBP');
      return;
    }

    if (imageAsset && previewStage === 'extracting') {
      setFormError('ກະລຸນາລໍຖ້າລະບົບຄັດແຍກຕາປະທັບໃຫ້ສຳເລັດກ່ອນ');
      return;
    }

    if (imageAsset && previewStage === 'error') {
      setFormError(
        previewError || 'ກະລຸນາເລືອກຮູບຕາປະທັບທີ່ຊັດເຈນກ່ອນບັນທຶກ'
      );
      return;
    }

    setSaving(true);
    try {
      if (!editingItem) {
        const formData = new FormData();
        formData.append('name', trimmedName);
        formData.append('stampType', stampType);
        formData.append('isActive', isActive ? 'true' : 'false');
        if (stampType === 'department' && parsedDeptId !== null) {
          formData.append('department', String(parsedDeptId));
        }

        if (Platform.OS === 'web' && imageAsset?.file) {
          formData.append('image', imageAsset.file);
        } else if (imageAsset) {
          formData.append('image', {
            uri: imageAsset.uri,
            name: imageAsset.name || 'stamp.png',
            type: imageAsset.mimeType || 'image/png',
          } as unknown as Blob);
        }

        const created = await signaturesApi.createStamp(formData);
        mergeKnownDepartments([created]);
      } else if (imageAsset) {
        const formData = new FormData();
        formData.append('name', trimmedName);
        formData.append('stampType', stampType);
        formData.append('isActive', isActive ? 'true' : 'false');
        formData.append(
          'department',
          stampType === 'department' && parsedDeptId !== null
            ? String(parsedDeptId)
            : ''
        );

        if (Platform.OS === 'web' && imageAsset.file) {
          formData.append('image', imageAsset.file);
        } else {
          formData.append('image', {
            uri: imageAsset.uri,
            name: imageAsset.name || 'stamp.png',
            type: imageAsset.mimeType || 'image/png',
          } as unknown as Blob);
        }

        const updated = await signaturesApi.updateStamp(editingItem.id, formData);
        mergeKnownDepartments([updated]);
      } else {
        const updated = await signaturesApi.updateStamp(editingItem.id, {
          name: trimmedName,
          stampType,
          department: stampType === 'company' ? null : parsedDeptId,
          isActive,
        });
        mergeKnownDepartments([updated]);
      }

      setModalVisible(false);
      await loadStamps(1, false);
      showAlert(
        'ສຳເລັດ',
        editingItem ? 'ອັບເດດຕາຈຳສຳເລັດແລ້ວ' : 'ເພີ່ມຕາຈຳໃໝ່ສຳເລັດແລ້ວ'
      );
    } catch (error: unknown) {
      setFormError(
        extractApiErrorMessage(error, 'ບໍ່ສາມາດບັນທຶກຂໍ້ມູນຕາຈຳໄດ້')
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: OrganizationStamp) => {
    setMutatingId(item.id);
    try {
      const updated = await signaturesApi.updateStamp(item.id, {
        isActive: !item.isActive,
      });
      setStamps((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    } catch (error: unknown) {
      showAlert(
        'ຜິດພາດ',
        extractApiErrorMessage(error, 'ບໍ່ສາມາດປ່ຽນສະຖານະຕາຈຳໄດ້')
      );
    } finally {
      setMutatingId(null);
    }
  };

  const handleDelete = (item: OrganizationStamp) => {
    showConfirm(
      'ລຶບຕາຈຳ',
      `ທ່ານຕ້ອງການລຶບຕາຈຳ "${item.name}" ຫຼື ບໍ່?`,
      'ລຶບ',
      () => {
        void (async () => {
          setMutatingId(item.id);
          try {
            await signaturesApi.deleteStamp(item.id);
            await loadStamps(1, false);
            showAlert('ສຳເລັດ', 'ລຶບຕາຈຳຮຽບຮ້ອຍແລ້ວ');
          } catch (error: unknown) {
            showAlert(
              'ຜິດພາດ',
              extractApiErrorMessage(error, 'ບໍ່ສາມາດລຶບຕາຈຳໄດ້')
            );
          } finally {
            setMutatingId(null);
          }
        })();
      },
      true,
      'trash'
    );
  };

  if (!isPrivilegedRole) {
    return (
      <View style={styles.deniedContainer}>
        <View style={styles.deniedCard}>
          <View style={styles.deniedIconWrap}>
            <ShieldAlert size={36} color={colors.danger} />
          </View>
          <Text style={styles.deniedTitle}>ບໍ່ມີສິດເຂົ້າເຖິງໜ້ານີ້</Text>
          <Text style={styles.deniedDesc}>
            ການຈັດການຕາຈຳອົງກອນ ແລະ ຕາຈຳພະແນກ ອະນຸຍາດສະເພາະຜູ້ອຳນວຍການ ແລະ ຜູ້ດູແລລະບົບເທົ່ານັ້ນ
          </Text>
        </View>
      </View>
    );
  }

  const activeStatusLabel =
    STATUS_OPTIONS.find((s) => s.key === activeFilter)?.label || 'ທຸກສະຖານະ';

  const renderItem = ({ item }: { item: OrganizationStamp }) => {
    const isMutating = mutatingId === item.id;
    const isCompany = item.stampType === 'company';
    const typeLabel = isCompany ? 'ຕາຈຳບໍລິສັດ' : 'ຕາຈຳພະແນກ';

    return (
      <View style={[styles.card, !item.isActive && styles.cardInactive]}>
        <View style={styles.cardTopRow}>
          <View style={styles.previewBox}>
            <ProtectedImage
              uri={item.imageUrl}
              refreshKey={item.updatedAt}
              resizeMode="contain"
              style={styles.previewImage}
              containerStyle={styles.previewInner}
              fallback={<Stamp size={30} color={colors.textMuted} />}
            />
          </View>

          <View style={styles.cardInfo}>
            <View style={styles.cardTitleRow}>
              <Text style={styles.cardTitle} numberOfLines={2}>
                {item.name}
              </Text>
              <Switch
                value={item.isActive}
                onValueChange={() => void handleToggleActive(item)}
                disabled={isMutating}
                trackColor={{
                  false: colors.border,
                  true: colors.success,
                }}
                thumbColor={colors.surface}
              />
            </View>

            <View style={styles.badgesRow}>
              <View
                style={[
                  styles.typePill,
                  {
                    backgroundColor: isCompany
                      ? colors.primaryLight
                      : colors.infoLight,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.typePillText,
                    { color: isCompany ? colors.primary : colors.info },
                  ]}
                >
                  {typeLabel}
                </Text>
              </View>

              {item.stampType === 'department' && (
                <View style={styles.deptBadge}>
                  <Building2 size={12} color={colors.textSecondary} />
                  <Text style={styles.deptText} numberOfLines={1}>
                    {item.departmentName ||
                      (item.department ? `ພະແນກ #${item.department}` : '-')}
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.statusRow}>
              <View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor: item.isActive
                      ? colors.success
                      : colors.textMuted,
                  },
                ]}
              />
              <Text
                style={[
                  styles.statusText,
                  {
                    color: item.isActive ? colors.success : colors.textSubtle,
                  },
                ]}
              >
                {item.isActive ? 'ກຳລັງໃຊ້ງານ' : 'ປິດໃຊ້ງານ'}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.cardFooter}>
          <TouchableOpacity
            style={styles.footerEditBtn}
            onPress={() => openEditModal(item)}
            disabled={isMutating}
            activeOpacity={0.75}
          >
            <Pencil size={15} color={colors.primary} />
            <Text style={styles.footerEditText}>ແກ້ໄຂ</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.footerDeleteBtn}
            onPress={() => handleDelete(item)}
            disabled={isMutating}
            activeOpacity={0.75}
          >
            <Trash2 size={15} color={colors.danger} />
            <Text style={styles.footerDeleteText}>ລຶບຕາຈຳ</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* Segmented Type Filter + Status Selector */}
      <View style={styles.controlsHeader}>
        <View style={styles.segmentedTrack}>
          {STAMP_TYPE_SEGMENTS.map((opt) => {
            const selected = stampTypeFilter === opt.key;
            return (
              <TouchableOpacity
                key={opt.key}
                style={[styles.segmentBtn, selected && styles.segmentBtnActive]}
                onPress={() => setStampTypeFilter(opt.key)}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.segmentText,
                    selected && styles.segmentTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.subBarRow}>
          <View style={styles.selectorGroup}>
            <TouchableOpacity
              style={[
                styles.selectorBtn,
                activeFilter !== 'all' && styles.selectorBtnActive,
              ]}
              onPress={() => setShowStatusModal(true)}
              activeOpacity={0.75}
            >
              <Text
                style={[
                  styles.selectorText,
                  activeFilter !== 'all' && styles.selectorTextActive,
                ]}
              >
                {activeStatusLabel}
              </Text>
              <ChevronDown
                size={15}
                color={
                  activeFilter !== 'all' ? colors.primary : colors.textSubtle
                }
              />
            </TouchableOpacity>

            {activeFilter !== 'all' && (
              <TouchableOpacity
                style={styles.resetBtn}
                onPress={() => setActiveFilter('all')}
                activeOpacity={0.75}
              >
                <RotateCcw size={13} color={colors.danger} />
                <Text style={styles.resetText}>ລ້າງ</Text>
              </TouchableOpacity>
            )}
          </View>

          <Text style={styles.countLabel}>{stamps.length} ລາຍການ</Text>
        </View>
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
              void loadStamps(1, false);
            }}
            style={styles.retryBtn}
          />
        </View>
      ) : (
        <FlatList
          data={stamps}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderItem}
          contentContainerStyle={[
            styles.list,
            { paddingBottom: Math.max(insets.bottom, spacing.lg) + 76 },
          ]}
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
            <View style={styles.emptyCard}>
              <View style={styles.emptyIconCircle}>
                <Stamp size={30} color={colors.primary} />
              </View>
              <Text style={styles.emptyTitle}>ບໍ່ພົບຂໍ້ມູນຕາຈຳ</Text>
              <Text style={styles.emptyDesc}>
                ກົດປຸ່ມ &ldquo;+ ເພີ່ມຕາຈຳ&rdquo; ມຸມລຸ່ມຂວາ ເພື່ອສ້າງຕາຈຳອົງກອນ ຫຼື ພະແນກ
              </Text>
            </View>
          }
        />
      )}

      {/* Floating Action Button */}
      <TouchableOpacity
        style={[
          styles.fab,
          { bottom: Math.max(insets.bottom, spacing.base) + spacing.xs },
        ]}
        onPress={openCreateModal}
        activeOpacity={0.85}
      >
        <Plus size={19} color={colors.onPrimary} />
        <Text style={styles.fabText}>ເພີ່ມຕາຈຳ</Text>
      </TouchableOpacity>

      {/* Status Filter Bottom Sheet */}
      <FilterOptionModal
        visible={showStatusModal}
        title="ເລືອກສະຖານະຕາຈຳ"
        allLabel="ທຸກສະຖານະ"
        options={STATUS_OPTIONS}
        selectedKey={activeFilter === 'all' ? null : activeFilter}
        onSelect={(key) =>
          setActiveFilter(key === '1' || key === '0' ? key : 'all')
        }
        onClose={() => setShowStatusModal(false)}
      />

      {/* Create / Edit Stamp Modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={closeModal}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalOverlayBg} />
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingItem ? 'ແກ້ໄຂຕາຈຳ' : 'ເພີ່ມຕາຈຳໃໝ່'}
              </Text>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={closeModal}
                accessibilityLabel="ປິດ"
              >
                <X size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled">
              {Boolean(formError) && (
                <View style={styles.errorBanner}>
                  <Text style={styles.errorBannerText}>{formError}</Text>
                </View>
              )}

              <Input
                label="ຊື່ຕາຈຳ *"
                placeholder="ເຊັ່ນ: ຕາປະທັບບໍລິສັດ"
                value={name}
                onChangeText={setName}
              />

              <Text style={styles.inputGroupLabel}>ປະເພດຕາຈຳ *</Text>
              <View style={styles.modeRow}>
                <TouchableOpacity
                  style={[
                    styles.modeChip,
                    stampType === 'company' && styles.modeChipActive,
                  ]}
                  onPress={() => setStampType('company')}
                >
                  <Text
                    style={[
                      styles.modeChipText,
                      stampType === 'company' && styles.modeChipTextActive,
                    ]}
                  >
                    ຕາຈຳບໍລິສັດ
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.modeChip,
                    stampType === 'department' && styles.modeChipActive,
                  ]}
                  onPress={() => setStampType('department')}
                >
                  <Text
                    style={[
                      styles.modeChipText,
                      stampType === 'department' && styles.modeChipTextActive,
                    ]}
                  >
                    ຕາຈຳພະແນກ
                  </Text>
                </TouchableOpacity>
              </View>

              {stampType === 'department' && (
                <View style={styles.deptSelectorBox}>
                  {knownDepartments.length > 0 && (
                    <View style={styles.knownDeptWrap}>
                      <Text style={styles.knownDeptLabel}>
                        ເລືອກຈາກພະແນກທີ່ມີໃນລະບົບ:
                      </Text>
                      <View style={styles.knownDeptChips}>
                        {knownDepartments.map((dept) => {
                          const isSelected =
                            departmentIdText.trim() === String(dept.id);
                          return (
                            <TouchableOpacity
                              key={dept.id}
                              style={[
                                styles.deptChip,
                                isSelected && styles.deptChipActive,
                              ]}
                              onPress={() => setDepartmentIdText(String(dept.id))}
                            >
                              <Text
                                style={[
                                  styles.deptChipText,
                                  isSelected && styles.deptChipTextActive,
                                ]}
                              >
                                {dept.name}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  )}

                  <Input
                    label="ລະຫັດພະແນກ *"
                    placeholder="ປ້ອນຕົວເລກລະຫັດພະແນກ ເຊັ່ນ: 1"
                    value={departmentIdText}
                    onChangeText={(t) =>
                      setDepartmentIdText(t.replace(/[^0-9]/g, ''))
                    }
                    keyboardType="number-pad"
                  />
                </View>
              )}

              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>ເປີດໃຊ້ງານຕາຈຳນີ້</Text>
                <Switch
                  value={isActive}
                  onValueChange={setIsActive}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor={colors.surface}
                />
              </View>

              <Text style={styles.inputGroupLabel}>
                {editingItem
                  ? 'ປ່ຽນຮູບຕາຈຳ (ປະວ່າງຖ້າໃຊ້ຮູບເດີມ)'
                  : 'ຮູບພາບຕາຈຳ *'}
              </Text>

              {imageAsset ? (
                <View style={styles.previewCard}>
                  <View style={styles.compareRow}>
                    <View style={styles.compareCol}>
                      <Text style={styles.compareLabel}>ຮູບຕົ້ນສະບັບ</Text>
                      <View style={styles.origThumbBox}>
                        <Image
                          source={{ uri: imageAsset.uri }}
                          style={styles.origThumb}
                          resizeMode="contain"
                        />
                      </View>
                    </View>

                    <ArrowRight size={18} color={colors.primary} />

                    <View style={styles.compareCol}>
                      <Text style={styles.compareLabel}>ຕາປະທັບກົມມົນ</Text>
                      <View
                        style={[
                          styles.modalSealCircle,
                          previewStage === 'ready' && styles.modalSealReady,
                          previewStage === 'error' && styles.modalSealError,
                        ]}
                      >
                        {previewStage === 'extracting' ? (
                          <ActivityIndicator size="small" color={colors.primary} />
                        ) : previewDataUrl ? (
                          <Image
                            source={{ uri: previewDataUrl }}
                            style={styles.previewResultImg}
                            resizeMode="contain"
                          />
                        ) : (
                          <AlertCircle size={24} color={colors.danger} />
                        )}
                      </View>
                    </View>
                  </View>

                  <View style={styles.stepsWrap}>
                    <View style={styles.stepRow}>
                      <CheckCircle2 size={15} color={colors.success} />
                      <Text style={[styles.stepText, styles.stepTextDone]}>
                        1. ອ່ານຮູບຕົ້ນສະບັບ ({imageAsset.name})
                      </Text>
                    </View>

                    <View style={styles.stepRow}>
                      {previewStage === 'extracting' ? (
                        <ActivityIndicator size="small" color={colors.primary} />
                      ) : previewStage === 'error' ? (
                        <AlertCircle size={15} color={colors.danger} />
                      ) : (
                        <CheckCircle2 size={15} color={colors.success} />
                      )}
                      <Text
                        style={[
                          styles.stepText,
                          previewStage === 'ready' && styles.stepTextDone,
                          previewStage === 'error' && styles.stepTextError,
                        ]}
                      >
                        2. ລົບພື້ນຫຼັງ ແລະ ຄັດແຍກໝຶກຕາປະທັບ
                      </Text>
                    </View>

                    <View style={styles.stepRow}>
                      {previewStage === 'ready' ? (
                        <CheckCircle2 size={15} color={colors.success} />
                      ) : (
                        <View style={styles.stepDotIdle} />
                      )}
                      <Text
                        style={[
                          styles.stepText,
                          previewStage === 'ready' && styles.stepTextDone,
                        ]}
                      >
                        3. ຈັດຂອບວົງມົນໂປ່ງໃສພ້ອມໃຊ້ງານ
                      </Text>
                    </View>
                  </View>

                  {Boolean(previewError) && (
                    <Text style={styles.previewErrorText}>{previewError}</Text>
                  )}

                  <TouchableOpacity
                    style={styles.changeImageBtn}
                    onPress={handlePickImage}
                    activeOpacity={0.75}
                  >
                    <Upload size={16} color={colors.primary} />
                    <Text style={styles.changeImageBtnText}>ເລືອກຮູບໃໝ່</Text>
                  </TouchableOpacity>
                </View>
              ) : editingItem ? (
                <View style={styles.previewCard}>
                  <View style={styles.currentStampRow}>
                    <View style={styles.modalSealCircle}>
                      <ProtectedImage
                        uri={editingItem.imageUrl}
                        refreshKey={editingItem.updatedAt}
                        resizeMode="contain"
                        style={styles.previewResultImg}
                        containerStyle={styles.previewInner}
                        fallback={<Stamp size={28} color={colors.textMuted} />}
                      />
                    </View>
                    <View style={styles.currentStampInfo}>
                      <Text style={styles.currentStampTitle}>
                        ຕາປະທັບປັດຈຸບັນ
                      </Text>
                      <Text style={styles.currentStampSub}>
                        ລະບົບຈະຕັດພື້ນຫຼັງ ແລະ ຈັດຂອບວົງມົນອັດຕະໂນມັດຫາກປ່ຽນຮູບໃໝ່
                      </Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    style={styles.changeImageBtn}
                    onPress={handlePickImage}
                    activeOpacity={0.75}
                  >
                    <Upload size={16} color={colors.primary} />
                    <Text style={styles.changeImageBtnText}>
                      ປ່ຽນຮູບຕາຈຳ (PNG, JPEG ຫຼື WEBP)
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <>
                  <TouchableOpacity
                    style={styles.uploadBox}
                    onPress={handlePickImage}
                    activeOpacity={0.75}
                  >
                    <Upload size={22} color={colors.primary} />
                    <Text style={styles.uploadBoxText}>
                      ເລືອກຮູບ PNG, JPEG ຫຼື WEBP (ສູງສຸດ 5 MB)
                    </Text>
                  </TouchableOpacity>
                  <Text style={styles.uploadHint}>
                    ລະບົບຈະຕັດພື້ນຫຼັງ ແລະ ຈັດຂອບຮູບກົມມົນໃຫ້ອັດຕະໂນມັດ (ແນະນຳຕາປະທັບສີແດງ ຫຼື ສີຟ້າ)
                  </Text>
                </>
              )}

              <View style={styles.modalActions}>
                <Button
                  title="ຍົກເລີກ"
                  variant="outline"
                  onPress={closeModal}
                  style={styles.flexBtn}
                />
                <Button
                  title={editingItem ? 'ບັນທຶກການແກ້ໄຂ' : 'ບັນທຶກຕາຈຳ'}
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
  deniedContainer: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  deniedCard: {
    width: '100%',
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    alignItems: 'center',
    ...shadows.sm,
  },
  deniedIconWrap: {
    width: 72,
    height: 72,
    borderRadius: radii.pill,
    backgroundColor: colors.dangerLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.base,
  },
  deniedTitle: {
    ...textStyles.h2,
    color: colors.textPrimary,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  deniedDesc: {
    ...textStyles.body,
    fontSize: 14,
    lineHeight: 22,
    color: colors.textSecondary,
    textAlign: 'center',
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
  subBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectorGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  selectorBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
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
    paddingVertical: 6,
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
  countLabel: {
    ...textStyles.caption,
    fontSize: 12,
    color: colors.textSubtle,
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
  errorText: {
    ...textStyles.body,
    fontSize: 14,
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
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    alignItems: 'center',
    marginTop: spacing.md,
    ...shadows.sm,
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: radii.pill,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  emptyTitle: {
    ...textStyles.h3,
    fontSize: 16,
    color: colors.textPrimary,
    marginBottom: 4,
  },
  emptyDesc: {
    ...textStyles.caption,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSubtle,
    textAlign: 'center',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.base,
    marginBottom: spacing.md,
    ...shadows.sm,
  },
  cardInactive: {
    opacity: 0.78,
  },
  cardTopRow: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'flex-start',
  },
  previewBox: {
    width: 84,
    height: 84,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  previewInner: {
    width: '100%',
    height: '100%',
    borderRadius: radii.pill,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  cardInfo: {
    flex: 1,
    gap: 6,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cardTitle: {
    ...textStyles.bodySemiBold,
    fontSize: 15,
    lineHeight: 21,
    color: colors.textPrimary,
    flex: 1,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  typePill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  typePillText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 11,
    lineHeight: 15,
  },
  deptBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  deptText: {
    fontFamily: fontFamilies.laoMedium,
    fontSize: 11,
    lineHeight: 15,
    color: colors.textSecondary,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: radii.pill,
  },
  statusText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 12,
    lineHeight: 17,
  },
  cardFooter: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  footerEditBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: radii.md,
    backgroundColor: colors.primaryLight,
  },
  footerEditText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 13,
    lineHeight: 18,
    color: colors.primary,
  },
  footerDeleteBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: radii.md,
    backgroundColor: colors.dangerLight,
  },
  footerDeleteText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 13,
    lineHeight: 18,
    color: colors.danger,
  },
  fab: {
    position: 'absolute',
    right: spacing.base,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
    paddingVertical: 13,
    borderRadius: radii.pill,
    ...shadows.fab,
  },
  fabText: {
    fontFamily: fontFamilies.laoBold,
    fontSize: 14,
    lineHeight: 20,
    color: colors.onPrimary,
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
    backgroundColor: colors.backdrop,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    padding: spacing.lg,
    maxHeight: '90%',
    ...shadows.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.base,
  },
  modalTitle: {
    ...textStyles.h3,
    color: colors.textPrimary,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: radii.pill,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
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
  inputGroupLabel: {
    ...textStyles.bodyMedium,
    fontSize: 14,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  modeRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.base,
  },
  modeChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    alignItems: 'center',
  },
  modeChipActive: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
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
  deptSelectorBox: {
    marginBottom: spacing.xs,
  },
  knownDeptWrap: {
    marginBottom: spacing.sm,
  },
  knownDeptLabel: {
    ...textStyles.caption,
    color: colors.textSubtle,
    marginBottom: spacing.xs,
  },
  knownDeptChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  deptChip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  deptChipActive: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  deptChipText: {
    fontFamily: fontFamilies.laoMedium,
    fontSize: 12,
    lineHeight: 18,
    color: colors.textSecondary,
  },
  deptChipTextActive: {
    fontFamily: fontFamilies.laoSemiBold,
    color: colors.primary,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.base,
    paddingVertical: spacing.xs,
  },
  switchLabel: {
    ...textStyles.bodyMedium,
    fontSize: 14,
    color: colors.textPrimary,
    flex: 1,
    marginRight: spacing.sm,
  },
  uploadBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: 14,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
    marginBottom: spacing.xs,
  },
  uploadHint: {
    ...textStyles.caption,
    fontSize: 12,
    lineHeight: 18,
    color: colors.textSubtle,
    marginBottom: spacing.lg,
  },
  previewCard: {
    backgroundColor: colors.background,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.lg,
    gap: spacing.md,
  },
  compareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    gap: spacing.sm,
  },
  compareCol: {
    alignItems: 'center',
    gap: 6,
  },
  compareLabel: {
    fontFamily: fontFamilies.laoMedium,
    fontSize: 12,
    lineHeight: 16,
    color: colors.textSecondary,
  },
  origThumbBox: {
    width: 72,
    height: 72,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  origThumb: {
    width: '100%',
    height: '100%',
  },
  modalSealCircle: {
    width: 84,
    height: 84,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  modalSealReady: {
    borderColor: colors.success,
  },
  modalSealError: {
    borderColor: colors.danger,
  },
  previewResultImg: {
    width: '100%',
    height: '100%',
  },
  stepsWrap: {
    gap: 6,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepDotIdle: {
    width: 15,
    height: 15,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  stepText: {
    ...textStyles.caption,
    fontSize: 12,
    lineHeight: 18,
    color: colors.textSecondary,
    flex: 1,
  },
  stepTextDone: {
    fontFamily: fontFamilies.laoSemiBold,
    color: colors.success,
  },
  stepTextError: {
    fontFamily: fontFamilies.laoSemiBold,
    color: colors.danger,
  },
  previewErrorText: {
    ...textStyles.caption,
    fontSize: 12,
    lineHeight: 18,
    color: colors.danger,
  },
  currentStampRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  currentStampInfo: {
    flex: 1,
    gap: 4,
  },
  currentStampTitle: {
    ...textStyles.bodySemiBold,
    fontSize: 14,
    color: colors.textPrimary,
  },
  currentStampSub: {
    ...textStyles.caption,
    fontSize: 12,
    lineHeight: 18,
    color: colors.textSubtle,
  },
  changeImageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  changeImageBtnText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 13,
    lineHeight: 18,
    color: colors.primary,
  },
  uploadBoxText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 13,
    lineHeight: 20,
    color: colors.primary,
    flexShrink: 1,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  flexBtn: {
    flex: 1,
  },
});

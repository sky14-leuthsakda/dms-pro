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
  Stamp,
  Plus,
  Pencil,
  Trash2,
  ShieldAlert,
  Upload,
  X,
  Building2,
} from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { ProtectedImage } from '../../components/common/ProtectedImage';
import { signaturesApi } from '../../services/api/signatures.api';
import { extractApiErrorMessage } from '../../services/api/client';
import { showAlert, showConfirm } from '../../services/alertHelper';
import type { OrganizationStamp } from '../../types/document';
import { colors, fontFamilies, radii, spacing, textStyles } from '../../theme';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_MIME = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
const ALLOWED_IMAGE_EXT = /\.(png|jpe?g|webp)$/i;

type StampTypeFilter = 'all' | 'company' | 'department';
type ActiveFilter = 'all' | '1' | '0';

interface KnownDepartment {
  id: number;
  name: string;
}

const STAMP_TYPE_FILTERS: { key: StampTypeFilter; label: string }[] = [
  { key: 'all', label: 'ທັງໝົດ' },
  { key: 'company', label: 'ຕາຈຳອົງກອນ' },
  { key: 'department', label: 'ຕາຈຳພະແນກ' },
];

const ACTIVE_FILTERS: { key: ActiveFilter; label: string }[] = [
  { key: 'all', label: 'ທຸກສະຖານະ' },
  { key: '1', label: 'ເປີດໃຊ້ງານ' },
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
  const isPrivilegedRole = user?.role === 'ceo' || user?.role === 'admin';

  const [stamps, setStamps] = useState<OrganizationStamp[]>([]);
  const [knownDepartments, setKnownDepartments] = useState<KnownDepartment[]>([]);
  const [stampTypeFilter, setStampTypeFilter] = useState<StampTypeFilter>('all');
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>('all');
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
  const [imageAsset, setImageAsset] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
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
      return Array.from(map.entries()).map(([id, deptName]) => ({ id, name: deptName }));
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
      loadStamps(1, false);
    }, [isPrivilegedRole, loadStamps])
  );

  const onRefresh = () => {
    if (!isPrivilegedRole) return;
    setRefreshing(true);
    loadStamps(1, false);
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
    loadStamps(page + 1, true);
  };

  const openCreateModal = () => {
    setEditingItem(null);
    setName('');
    setStampType('company');
    setDepartmentIdText('');
    setIsActive(true);
    setImageAsset(null);
    setFormError(null);
    setModalVisible(true);
  };

  const openEditModal = (item: OrganizationStamp) => {
    setEditingItem(item);
    setName(item.name);
    setStampType(item.stampType);
    setDepartmentIdText(item.department ? String(item.department) : '');
    setIsActive(Boolean(item.isActive));
    setImageAsset(null);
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
        setFormError('ຂະໜາດຮູບຕາຈຳຕ້ອງບໍ່ເກີນ 5 MB');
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
    if (!trimmedName) {
      setFormError('ກະລຸນາປ້ອນຊື່ຕາຈຳ');
      return;
    }

    let parsedDeptId: number | null = null;
    if (stampType === 'department') {
      const numeric = Number(departmentIdText.trim());
      if (!departmentIdText.trim() || !Number.isInteger(numeric) || numeric <= 0) {
        setFormError('ກະລຸນາເລືອກ ຫຼື ປ້ອນລະຫັດພະແນກ (ID) ທີ່ຖືກຕ້ອງ');
        return;
      }
      parsedDeptId = numeric;
    }

    if (!editingItem && !imageAsset) {
      setFormError('ກະລຸນາເລືອກຮູບພາບຕາຈຳ (PNG/JPEG/WEBP)');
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
        // Multipart PATCH: clear department with empty string when switching to company
        const formData = new FormData();
        formData.append('name', trimmedName);
        formData.append('stampType', stampType);
        formData.append('isActive', isActive ? 'true' : 'false');
        formData.append(
          'department',
          stampType === 'department' && parsedDeptId !== null ? String(parsedDeptId) : ''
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
        // JSON PATCH: send explicit null when switching to company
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
      setFormError(extractApiErrorMessage(error, 'ບໍ່ສາມາດບັນທຶກຂໍ້ມູນຕາຈຳໄດ້'));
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
      showAlert('ຜິດພາດ', extractApiErrorMessage(error, 'ບໍ່ສາມາດປ່ຽນສະຖານະຕາຈຳໄດ້'));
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
            showAlert('ຜິດພາດ', extractApiErrorMessage(error, 'ບໍ່ສາມາດລຶບຕາຈຳໄດ້'));
          } finally {
            setMutatingId(null);
          }
        })();
      },
      true
    );
  };

  // RBAC role guard: render Lao permission-denied state without firing API requests
  if (!isPrivilegedRole) {
    return (
      <View style={styles.deniedContainer}>
        <View style={styles.deniedCard}>
          <View style={styles.deniedIconWrap}>
            <ShieldAlert size={36} color={colors.danger} />
          </View>
          <Text style={styles.deniedTitle}>ບໍ່ມີສິດເຂົ້າເຖິງໜ້ານີ້</Text>
          <Text style={styles.deniedDesc}>
            ການຈັດການຕາຈຳອົງກອນ ແລະ ຕາຈຳພະແນກ ອະນຸຍາດສະເພາະຜູ້ບໍລິຫານ (CEO) ແລະ ຜູ້ດູແລລະບົບ (Admin) ເທົ່ານັ້ນ
          </Text>
        </View>
      </View>
    );
  }

  const renderItem = ({ item }: { item: OrganizationStamp }) => {
    const isMutating = mutatingId === item.id;
    const typeLabel =
      item.stampTypeDisplay ||
      (item.stampType === 'company' ? 'ຕາຈຳອົງກອນ' : 'ຕາຈຳພະແນກ');

    return (
      <View style={styles.card}>
        <View style={styles.cardTopRow}>
          <View style={styles.previewBox}>
            <ProtectedImage
              uri={item.imageUrl}
              refreshKey={item.updatedAt}
              resizeMode="contain"
              style={styles.previewImage}
              containerStyle={styles.previewInner}
              fallback={<Stamp size={28} color={colors.textMuted} />}
            />
          </View>

          <View style={styles.cardInfo}>
            <Text style={styles.cardTitle} numberOfLines={1}>
              {item.name}
            </Text>
            <Text style={styles.cardMeta} numberOfLines={1}>
              {typeLabel}
            </Text>
            {item.stampType === 'department' && (
              <View style={styles.deptRow}>
                <Building2 size={13} color={colors.textSubtle} />
                <Text style={styles.deptText} numberOfLines={1}>
                  {item.departmentName ||
                    (item.department ? `ພະແນກ #${item.department}` : '-')}
                </Text>
              </View>
            )}
            <View
              style={[
                styles.statusBadge,
                {
                  backgroundColor: item.isActive
                    ? colors.successLight
                    : colors.background,
                },
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeText,
                  { color: item.isActive ? colors.success : colors.textSubtle },
                ]}
              >
                {item.isActive ? 'ກຳລັງໃຊ້ງານ' : 'ປິດໃຊ້ງານ'}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.cardActions}>
          <TouchableOpacity
            style={styles.actionChipPrimary}
            onPress={() => handleToggleActive(item)}
            disabled={isMutating}
          >
            <Text style={styles.actionChipPrimaryText}>
              {item.isActive ? 'ປິດໃຊ້ງານ' : 'ເປີດໃຊ້ງານ'}
            </Text>
          </TouchableOpacity>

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
    );
  };

  return (
    <View style={styles.container}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <Text style={styles.headerDesc}>ຕາຈຳອົງກອນ ແລະ ຕາຈຳພະແນກ</Text>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={openCreateModal}
          activeOpacity={0.8}
        >
          <Plus size={18} color={colors.onPrimary} />
          <Text style={styles.addBtnText}>ເພີ່ມຕາຈຳ</Text>
        </TouchableOpacity>
      </View>

      {/* Filter Bar */}
      <View style={styles.filterBar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterScroll}
        >
          {STAMP_TYPE_FILTERS.map((opt) => {
            const selected = stampTypeFilter === opt.key;
            return (
              <TouchableOpacity
                key={opt.key}
                style={[styles.filterChip, selected && styles.filterChipActive]}
                onPress={() => setStampTypeFilter(opt.key)}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    selected && styles.filterChipTextActive,
                  ]}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterScroll}
        >
          {ACTIVE_FILTERS.map((opt) => {
            const selected = activeFilter === opt.key;
            return (
              <TouchableOpacity
                key={opt.key}
                style={[styles.filterChip, selected && styles.filterChipActive]}
                onPress={() => setActiveFilter(opt.key)}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    selected && styles.filterChipTextActive,
                  ]}
                >
                  {opt.label}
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
      ) : errorMessage ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{errorMessage}</Text>
          <Button
            title="ລອງໃໝ່"
            onPress={() => {
              setLoading(true);
              loadStamps(1, false);
            }}
            style={styles.retryBtn}
          />
        </View>
      ) : (
        <FlatList
          data={stamps}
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
              <Stamp size={40} color={colors.textMuted} />
              <Text style={styles.emptyTitle}>ບໍ່ພົບຂໍ້ມູນຕາຈຳ</Text>
              <Text style={styles.emptyDesc}>
                ກົດປຸ່ມ &ldquo;ເພີ່ມຕາຈຳ&rdquo; ເພື່ອສ້າງຕາຈຳອົງກອນ ຫຼື ພະແນກ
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
                {editingItem ? 'ແກ້ໄຂຕາຈຳ' : 'ເພີ່ມຕາຈຳໃໝ່'}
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
                label="ຊື່ຕາຈຳ *"
                placeholder="ເຊັ່ນ: ຕາຈຳປະທັບອົງກອນ"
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
                    ຕາຈຳອົງກອນ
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
                          const isSelected = departmentIdText.trim() === String(dept.id);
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
                                {dept.name} (#{dept.id})
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  )}

                  <Input
                    label="ລະຫັດພະແນກ (ID) *"
                    placeholder="ປ້ອນຕົວເລກ ID ຂອງພະແນກ ເຊັ່ນ: 1"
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
                  ? 'ປ່ຽນຮູບຕາຈຳ (ປ່ອຍວ່າງຫາກຕ້ອງການໃຊ້ຮູບເດີມ)'
                  : 'ຮູບພາບຕາຈຳ *'}
              </Text>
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

              <View style={styles.modalActions}>
                <Button
                  title="ຍົກເລີກ"
                  variant="outline"
                  onPress={() => setModalVisible(false)}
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
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    alignItems: 'center',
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
    color: colors.text,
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
  filterBar: {
    backgroundColor: colors.surface,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.xs,
  },
  filterScroll: {
    paddingHorizontal: spacing.base,
    gap: spacing.sm,
  },
  filterChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  filterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterChipText: {
    fontFamily: fontFamilies.laoMedium,
    fontSize: 12,
    lineHeight: 18,
    color: colors.textSecondary,
  },
  filterChipTextActive: {
    fontFamily: fontFamilies.laoSemiBold,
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
  cardTopRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  previewBox: {
    width: 84,
    height: 84,
    borderRadius: radii.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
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
    width: '88%',
    height: '88%',
  },
  cardInfo: {
    flex: 1,
    gap: 4,
  },
  cardTitle: {
    ...textStyles.bodySemiBold,
    color: colors.text,
  },
  cardMeta: {
    ...textStyles.caption,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSecondary,
  },
  deptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  deptText: {
    ...textStyles.caption,
    color: colors.textSubtle,
    flex: 1,
  },
  statusBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.pill,
    marginTop: 2,
  },
  statusBadgeText: {
    ...textStyles.badge,
  },
  cardActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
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
    maxHeight: '90%',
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
    marginBottom: spacing.base,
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
  deptSelectorBox: {
    marginBottom: spacing.xs,
  },
  knownDeptWrap: {
    marginBottom: spacing.md,
  },
  knownDeptLabel: {
    ...textStyles.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  knownDeptChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  deptChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  deptChipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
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
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
  },
  switchLabel: {
    ...textStyles.bodyMedium,
    fontSize: 14,
    lineHeight: 22,
    color: colors.text,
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

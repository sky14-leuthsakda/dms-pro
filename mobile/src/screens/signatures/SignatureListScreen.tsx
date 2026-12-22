import React, { useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Modal,
} from 'react-native';
import {
  useFocusEffect,
  useNavigation,
  type CompositeNavigationProp,
} from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { PenTool, Clock, XCircle, CheckCircle2 } from 'lucide-react-native';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { signaturesApi } from '../../services/api/signatures.api';
import { extractApiErrorMessage } from '../../services/api/client';
import { showAlert } from '../../services/alertHelper';
import type { SignatureRequest } from '../../types/document';
import type {
  AppTabParamList,
  RootStackParamList,
} from '../../navigation/types';
import { colors, fontFamilies, radii, spacing, textStyles } from '../../theme';

type SignatureListNavProp = CompositeNavigationProp<
  BottomTabNavigationProp<AppTabParamList, 'SignaturesTab'>,
  NativeStackNavigationProp<RootStackParamList>
>;
type SignatureTab = 'pending' | 'sent';

export const SignatureListScreen = () => {
  const navigation = useNavigation<SignatureListNavProp>();
  const [activeTab, setActiveTab] = useState<SignatureTab>('pending');
  const [items, setItems] = useState<SignatureRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const loadingMoreRef = useRef(false);
  const requestSeqRef = useRef(0);

  const [declineTarget, setDeclineTarget] = useState<SignatureRequest | null>(null);
  const [declineReason, setDeclineReason] = useState('');
  const [declining, setDeclining] = useState(false);

  const loadSignatures = useCallback(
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
        const res =
          activeTab === 'pending'
            ? await signaturesApi.getPendingSignatures(targetPage)
            : await signaturesApi.getSentSignatures(targetPage);
        if (seq !== requestSeqRef.current) return;
        const nextItems = res.results || [];
        setItems((prev) => {
          if (!append) return nextItems;
          const seen = new Set(prev.map((x) => x.id));
          return [...prev, ...nextItems.filter((x) => !seen.has(x.id))];
        });
        setPage(targetPage);
        setHasNextPage(Boolean(res.next));
      } catch (error: unknown) {
        if (seq !== requestSeqRef.current) return;
        if (!append) {
          setItems([]);
        }
        setErrorMessage(extractApiErrorMessage(error, 'ບໍ່ສາມາດໂຫຼດລາຍການຄຳຂໍເຊັນໄດ້'));
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
          setLoadingMore(false);
          loadingMoreRef.current = false;
        }
      }
    },
    [activeTab]
  );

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
    if (!loadingMoreRef.current && !loadingMore && hasNextPage && !loading && !refreshing) {
      loadingMoreRef.current = true;
      setLoadingMore(true);
      loadSignatures(page + 1, true);
    }
  };

  const openDeclineModal = (item: SignatureRequest) => {
    setDeclineTarget(item);
    setDeclineReason('');
  };

  const handleConfirmDecline = async () => {
    if (!declineTarget) return;
    setDeclining(true);
    try {
      await signaturesApi.declineSignature(declineTarget.id, declineReason.trim());
      setDeclineTarget(null);
      setDeclineReason('');
      showAlert('ສຳເລັດ', 'ປະຕິເສດຄຳຂໍເຊັນແລ້ວ');
      loadSignatures(1, false);
    } catch (error: unknown) {
      showAlert('ຜິດພາດ', extractApiErrorMessage(error, 'ບໍ່ສາມາດປະຕິເສດໄດ້'));
    } finally {
      setDeclining(false);
    }
  };

  const renderStatusBadge = (item: SignatureRequest) => {
    if (item.status === 'signed') {
      return (
        <View style={[styles.statusBadge, { backgroundColor: colors.successLight }]}>
          <CheckCircle2 size={13} color={colors.success} />
          <Text style={[styles.statusText, { color: colors.success }]}>
            {item.statusDisplay || 'ເຊັນແລ້ວ'}
          </Text>
        </View>
      );
    }
    if (item.status === 'declined') {
      return (
        <View style={[styles.statusBadge, { backgroundColor: colors.dangerLight }]}>
          <XCircle size={13} color={colors.danger} />
          <Text style={[styles.statusText, { color: colors.danger }]}>
            {item.statusDisplay || 'ປະຕິເສດ'}
          </Text>
        </View>
      );
    }
    return (
      <View style={[styles.statusBadge, { backgroundColor: colors.warningLight }]}>
        <Clock size={13} color={colors.warning} />
        <Text style={[styles.statusText, { color: colors.warning }]}>
          {item.statusDisplay || 'ລໍຖ້າເຊັນ'}
        </Text>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.tabsRow}>
        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'pending' && styles.tabButtonActive]}
          onPress={() => setActiveTab('pending')}
        >
          <Text style={[styles.tabText, activeTab === 'pending' && styles.tabTextActive]}>
            ລໍຖ້າຂ້ອຍເຊັນ
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabButton, activeTab === 'sent' && styles.tabButtonActive]}
          onPress={() => setActiveTab('sent')}
        >
          <Text style={[styles.tabText, activeTab === 'sent' && styles.tabTextActive]}>
            ທີ່ຂ້ອຍສົ່ງໄປ
          </Text>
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
          />
        </View>
      ) : (
        <FlatList
          data={items}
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
              <Text style={styles.emptyText}>
                {activeTab === 'pending' ? 'ບໍ່ມີເອກະສານລໍຖ້າເຊັນ' : 'ຍັງບໍ່ມີຄຳຂໍທີ່ສົ່ງໄປ'}
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const requesterName = item.requester?.fullName || item.requester?.username || '-';
            const assigneeName = item.assignedTo?.fullName || item.assignedTo?.username || '-';
            const dateLabel = new Date(item.createdAt).toLocaleDateString('lo-LA');

            return (
              <View style={styles.card}>
                <View style={styles.header}>
                  <Text style={styles.title}>{item.document.title}</Text>
                  <Text style={styles.docNo}>
                    {activeTab === 'pending'
                      ? `ຜູ້ຂໍ: ${requesterName} • ${dateLabel}`
                      : `ສົ່ງເຖິງ: ${assigneeName} • ${dateLabel}`}
                  </Text>
                </View>

                {renderStatusBadge(item)}

                {Boolean(item.message) && <Text style={styles.message}>{item.message}</Text>}

                {activeTab === 'pending' && item.status === 'pending' && (
                  <View style={styles.actionsRow}>
                    <TouchableOpacity
                      style={styles.declineBtn}
                      onPress={() => openDeclineModal(item)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.declineBtnText}>ປະຕິເສດ</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.signBtn}
                      onPress={() =>
                        navigation.navigate('SignPad', {
                          requestId: item.id,
                          documentTitle: item.document.title,
                          requesterName,
                          message: item.message,
                        })
                      }
                      activeOpacity={0.8}
                    >
                      <PenTool size={16} color={colors.onPrimary} />
                      <Text style={styles.signBtnText}>ເຊັນເອກະສານ</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            );
          }}
        />
      )}

      {/* Optional Decline Reason Modal */}
      <Modal
        visible={Boolean(declineTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setDeclineTarget(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalOverlayBg} />
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>ປະຕິເສດການເຊັນ</Text>
            <Text style={styles.modalSubtitle} numberOfLines={2}>
              {declineTarget?.document.title}
            </Text>

            <Input
              label="ເຫດຜົນການປະຕິເສດ (ທາງເລືອກ)"
              placeholder="ລະບຸເຫດຜົນເຖິງຜູ້ສົ່ງຄຳຂໍ..."
              value={declineReason}
              onChangeText={setDeclineReason}
              multiline
            />

            <View style={styles.modalActions}>
              <Button
                title="ຍົກເລີກ"
                variant="outline"
                onPress={() => setDeclineTarget(null)}
                style={styles.modalBtn}
                disabled={declining}
              />
              <Button
                title="ຢືນຢັນປະຕິເສດ"
                variant="danger"
                onPress={handleConfirmDecline}
                loading={declining}
                style={styles.modalBtn}
              />
            </View>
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
  tabsRow: {
    flexDirection: 'row',
    padding: spacing.base,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  tabButtonActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  tabText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 14,
    lineHeight: 22,
    color: colors.textSubtle,
  },
  tabTextActive: {
    color: colors.onPrimary,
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
    padding: spacing.base,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.md,
  },
  header: {
    marginBottom: spacing.sm,
  },
  title: {
    ...textStyles.bodySemiBold,
    fontSize: 16,
    color: colors.textPrimary,
  },
  docNo: {
    ...textStyles.caption,
    color: colors.textSubtle,
    marginTop: spacing.xs,
  },
  statusBadge: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.sm,
    marginBottom: 10,
  },
  statusText: {
    ...textStyles.badge,
    fontSize: 12,
  },
  message: {
    ...textStyles.body,
    fontSize: 13,
    color: colors.textSecondary,
    marginBottom: spacing.md,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  declineBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: radii.sm,
  },
  declineBtnText: {
    fontFamily: fontFamilies.laoSemiBold,
    color: colors.danger,
    fontSize: 14,
    lineHeight: 22,
  },
  signBtn: {
    flex: 2,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: radii.sm,
    gap: spacing.sm,
  },
  signBtnText: {
    fontFamily: fontFamilies.laoSemiBold,
    color: colors.onPrimary,
    fontSize: 14,
    lineHeight: 22,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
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
    borderRadius: radii.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalTitle: {
    ...textStyles.h3,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  modalSubtitle: {
    ...textStyles.caption,
    fontSize: 13,
    color: colors.textSubtle,
    marginBottom: spacing.base,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  modalBtn: {
    flex: 1,
  },
});

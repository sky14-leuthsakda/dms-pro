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
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  MessageSquare,
  PenTool,
  XCircle,
} from 'lucide-react-native';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import {
  SignatureRequestStepper,
  SignatureRoadmapEmptyGuide,
} from '../../components/signatures/SignatureWorkflowTimeline';
import { signaturesApi } from '../../services/api/signatures.api';
import { extractApiErrorMessage } from '../../services/api/client';
import { showAlert } from '../../services/alertHelper';
import type { SignatureRequest } from '../../types/document';
import type { AppTabParamList, RootStackParamList } from '../../navigation/types';
import {
  colors,
  fontFamilies,
  radii,
  shadows,
  spacing,
  textStyles,
} from '../../theme';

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
        setErrorMessage(
          extractApiErrorMessage(error, 'ບໍ່ສາມາດໂຫຼດລາຍການຄຳຂໍເຊັນໄດ້')
        );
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
      void loadSignatures(1, false);
    }, [loadSignatures])
  );

  const onRefresh = () => {
    setRefreshing(true);
    void loadSignatures(1, false);
  };

  const onEndReached = () => {
    if (
      !loadingMoreRef.current &&
      !loadingMore &&
      hasNextPage &&
      !loading &&
      !refreshing
    ) {
      loadingMoreRef.current = true;
      setLoadingMore(true);
      void loadSignatures(page + 1, true);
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
      await signaturesApi.declineSignature(
        declineTarget.id,
        declineReason.trim()
      );
      setDeclineTarget(null);
      setDeclineReason('');
      showAlert('ສຳເລັດ', 'ປະຕິເສດຄຳຂໍເຊັນແລ້ວ');
      void loadSignatures(1, false);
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
      {/* Segmented Pill Switcher */}
      <View style={styles.tabsHeader}>
        <View style={styles.segmentedTrack}>
          <TouchableOpacity
            style={[
              styles.segmentBtn,
              activeTab === 'pending' && styles.segmentBtnActive,
            ]}
            onPress={() => setActiveTab('pending')}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.segmentText,
                activeTab === 'pending' && styles.segmentTextActive,
              ]}
            >
              ລໍຖ້າຂ້ອຍເຊັນ
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.segmentBtn,
              activeTab === 'sent' && styles.segmentBtnActive,
            ]}
            onPress={() => setActiveTab('sent')}
            activeOpacity={0.8}
          >
            <Text
              style={[
                styles.segmentText,
                activeTab === 'sent' && styles.segmentTextActive,
              ]}
            >
              ທີ່ຂ້ອຍສົ່ງໄປ
            </Text>
          </TouchableOpacity>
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
              void loadSignatures(1, false);
            }}
          />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id.toString()}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          onEndReached={onEndReached}
          onEndReachedThreshold={0.4}
          contentContainerStyle={styles.list}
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
            <SignatureRoadmapEmptyGuide
              mode={activeTab}
              onGoDocuments={() => navigation.navigate('DocumentsTab')}
            />
          }
          renderItem={({ item }) => {
            const requesterName =
              item.requester?.fullName || item.requester?.username || '-';
            const assigneeName =
              item.assignedTo?.fullName || item.assignedTo?.username || '-';
            const createdDate = new Date(item.createdAt).toLocaleDateString('lo-LA');
            const completedDate = item.completedAt
              ? new Date(item.completedAt).toLocaleDateString('lo-LA')
              : null;

            return (
              <View style={styles.card}>
                {/* Document Header Row (tap to preview document details) */}
                <TouchableOpacity
                  style={styles.cardHeaderRow}
                  onPress={() =>
                    navigation.navigate('DocumentDetail', { id: item.document.id })
                  }
                  activeOpacity={0.75}
                >
                  <View style={styles.docIconWrap}>
                    <FileText size={18} color={colors.primary} />
                  </View>
                  <View style={styles.docTitleWrap}>
                    <Text style={styles.title} numberOfLines={2}>
                      {item.document.title}
                    </Text>
                    <View style={styles.badgeLine}>{renderStatusBadge(item)}</View>
                  </View>
                  <ChevronRight size={18} color={colors.textMuted} />
                </TouchableOpacity>

                {/* Step 1 -> Step 2 -> Step 3 Timeline Track */}
                <SignatureRequestStepper
                  status={item.status}
                  requesterName={requesterName}
                  assigneeName={assigneeName}
                  createdDate={createdDate}
                  completedDate={completedDate}
                />

                {Boolean(item.message) && (
                  <View style={styles.messageBox}>
                    <MessageSquare size={14} color={colors.textSubtle} />
                    <Text style={styles.message}>{item.message}</Text>
                  </View>
                )}

                {activeTab === 'pending' && item.status === 'pending' ? (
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
                ) : (
                  <TouchableOpacity
                    style={styles.detailShortcutBtn}
                    onPress={() =>
                      navigation.navigate('DocumentDetail', { id: item.document.id })
                    }
                    activeOpacity={0.75}
                  >
                    <Text style={styles.detailShortcutText}>ເບິ່ງລາຍລະອຽດເອກະສານ</Text>
                    <ChevronRight size={15} color={colors.primary} />
                  </TouchableOpacity>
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
              label="ເຫດຜົນການປະຕິເສດ"
              placeholder="ລະບຸເຫດຜົນເຖິງຜູ້ສົ່ງຄຳຂໍ ຖ້າມີ..."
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
  tabsHeader: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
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
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSubtle,
  },
  segmentTextActive: {
    fontFamily: fontFamilies.laoBold,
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
    borderRadius: radii.xl,
    padding: spacing.base,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.md,
    ...shadows.sm,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  docIconWrap: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  docTitleWrap: {
    flex: 1,
    gap: 6,
  },
  title: {
    ...textStyles.bodySemiBold,
    fontSize: 15,
    lineHeight: 22,
    color: colors.textPrimary,
  },
  badgeLine: {
    flexDirection: 'row',
  },
  statusBadge: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  statusText: {
    ...textStyles.badge,
    fontSize: 11,
  },
  messageBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.background,
    borderRadius: radii.md,
    padding: spacing.sm,
    marginBottom: spacing.md,
  },
  message: {
    ...textStyles.body,
    fontSize: 13,
    lineHeight: 19,
    color: colors.textSecondary,
    flex: 1,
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
    borderRadius: radii.md,
  },
  declineBtnText: {
    fontFamily: fontFamilies.laoSemiBold,
    color: colors.danger,
    fontSize: 14,
    lineHeight: 20,
  },
  signBtn: {
    flex: 2,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: radii.md,
    gap: spacing.sm,
  },
  signBtnText: {
    fontFamily: fontFamilies.laoSemiBold,
    color: colors.onPrimary,
    fontSize: 14,
    lineHeight: 20,
  },
  detailShortcutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 9,
    borderRadius: radii.md,
    backgroundColor: colors.primaryLight,
  },
  detailShortcutText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 13,
    lineHeight: 18,
    color: colors.primary,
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
    backgroundColor: colors.backdrop,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.lg,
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

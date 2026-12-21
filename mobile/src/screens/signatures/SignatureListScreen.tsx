import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { PenTool, Clock, XCircle, CheckCircle2 } from 'lucide-react-native';
import { Button } from '../../components/common/Button';
import { signaturesApi } from '../../services/api/signatures.api';
import { extractApiErrorMessage } from '../../services/api/client';
import { showAlert, showConfirm } from '../../services/alertHelper';
import type { SignatureRequest } from '../../types/document';
import type { SignatureStackParamList } from '../../navigation/AppNavigator';
import { colors } from '../../theme/colors';

type SignatureListNavProp = NativeStackNavigationProp<SignatureStackParamList, 'SignatureList'>;
type SignatureTab = 'pending' | 'sent';

export const SignatureListScreen = () => {
  const navigation = useNavigation<SignatureListNavProp>();
  const [activeTab, setActiveTab] = useState<SignatureTab>('pending');
  const [items, setItems] = useState<SignatureRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadSignatures = useCallback(async () => {
    try {
      setErrorMessage(null);
      const res =
        activeTab === 'pending'
          ? await signaturesApi.getPendingSignatures()
          : await signaturesApi.getSentSignatures();
      setItems(res.results || []);
    } catch (error: unknown) {
      setItems([]);
      setErrorMessage(extractApiErrorMessage(error, 'ບໍ່ສາມາດໂຫຼດລາຍການຄຳຂໍເຊັນໄດ້'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeTab]);

  useEffect(() => {
    setLoading(true);
    loadSignatures();
  }, [loadSignatures]);

  useFocusEffect(
    useCallback(() => {
      loadSignatures();
    }, [loadSignatures])
  );

  const onRefresh = () => {
    setRefreshing(true);
    loadSignatures();
  };

  const handleDecline = (item: SignatureRequest) => {
    showConfirm(
      'ປະຕິເສດການເຊັນ',
      `ທ່ານແນ່ໃຈບໍ່ວ່າຕ້ອງການປະຕິເສດເອກະສານ "${item.document.title}"?`,
      'ຢືນຢັນປະຕິເສດ',
      async () => {
        try {
          await signaturesApi.declineSignature(item.id);
          showAlert('ສຳເລັດ', 'ປະຕິເສດຄຳຂໍເຊັນແລ້ວ');
          loadSignatures();
        } catch (error: unknown) {
          showAlert('ຜິດພາດ', extractApiErrorMessage(error, 'ບໍ່ສາມາດປະຕິເສດໄດ້'));
        }
      },
      true
    );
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
          <Button title="ລອງໃໝ່" onPress={loadSignatures} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id.toString()}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          contentContainerStyle={styles.list}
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
                      onPress={() => handleDecline(item)}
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
                      <PenTool size={16} color={colors.surface} />
                      <Text style={styles.signBtnText}>ເຊັນເອກະສານ</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            );
          }}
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
  tabsRow: {
    flexDirection: 'row',
    padding: 16,
    paddingBottom: 8,
    gap: 8,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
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
    fontSize: 14,
    fontWeight: '600',
    color: colors.textMuted,
  },
  tabTextActive: {
    color: colors.surface,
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
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 12,
  },
  header: {
    marginBottom: 8,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    lineHeight: 23,
  },
  docNo: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 4,
  },
  statusBadge: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    marginBottom: 10,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  message: {
    fontSize: 13,
    color: colors.textSecondary,
    marginBottom: 12,
    lineHeight: 20,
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
    borderRadius: 8,
  },
  declineBtnText: {
    color: colors.danger,
    fontWeight: '600',
    fontSize: 14,
  },
  signBtn: {
    flex: 2,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 8,
    gap: 8,
  },
  signBtnText: {
    color: colors.surface,
    fontWeight: '600',
    fontSize: 14,
  },
});

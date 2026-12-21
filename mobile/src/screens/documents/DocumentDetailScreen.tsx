import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import { Star, Send, Download, MessageSquare } from 'lucide-react-native';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { documentsApi } from '../../services/api/documents.api';
import { signaturesApi } from '../../services/api/signatures.api';
import { extractApiErrorMessage } from '../../services/api/client';
import { handleWebBlobAction } from '../../services/webFileHelper';
import { showAlert } from '../../services/alertHelper';
import type { DocumentDetail, SignerOption } from '../../types/document';
import type { DocumentStackParamList } from '../../navigation/AppNavigator';
import { colors } from '../../theme/colors';

type DocumentDetailRouteProp = RouteProp<DocumentStackParamList, 'DocumentDetail'>;

export const DocumentDetailScreen = () => {
  const route = useRoute<DocumentDetailRouteProp>();
  const documentId = route.params?.id;

  const [document, setDocument] = useState<DocumentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);

  const [showSigners, setShowSigners] = useState(false);
  const [signers, setSigners] = useState<SignerOption[]>([]);
  const [selectedSignerId, setSelectedSignerId] = useState<number | null>(null);
  const [requestMessage, setRequestMessage] = useState('');
  const [sendingRequest, setSendingRequest] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!documentId) {
      setErrorMessage('ບໍ່ພົບລະຫັດເອກະສານ');
      setLoading(false);
      return;
    }

    try {
      setErrorMessage(null);
      const data = await documentsApi.getDocumentDetail(documentId);
      setDocument(data);
    } catch (error: unknown) {
      setErrorMessage(extractApiErrorMessage(error, 'ບໍ່ສາມາດໂຫຼດລາຍລະອຽດເອກະສານໄດ້'));
    } finally {
      setLoading(false);
    }
  }, [documentId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleToggleFavorite = async () => {
    if (!document) return;
    try {
      const res = await documentsApi.toggleFavorite(document.id);
      setDocument({ ...document, isFavorite: res.favorited });
    } catch (error: unknown) {
      showAlert('ຜິດພາດ', extractApiErrorMessage(error, 'ບໍ່ສາມາດປັບປຸງລາຍການໂປດໄດ້'));
    }
  };

  const handleOpenFile = async () => {
    if (!document) return;
    if (Platform.OS !== 'web') {
      showAlert(
        'ແຈ້ງເຕືອນ',
        'ການເປີດໄຟລ໌ແບບເຂົ້າລະຫັດໃນ Android/iOS ຕ້ອງການ expo-file-system ແລະ expo-sharing ກ່ອນ (ປະຈຸບັນຮອງຮັບເທິງ Web Browser)'
      );
      return;
    }

    setDownloading(true);
    try {
      const blob = await documentsApi.downloadFileBlob(document.id, false);
      handleWebBlobAction(blob, { download: false, fileName: document.fileName });
    } catch (error: unknown) {
      showAlert('ຜິດພາດ', extractApiErrorMessage(error, 'ບໍ່ສາມາດດາວໂຫຼດໄຟລ໌ເອກະສານໄດ້'));
    } finally {
      setDownloading(false);
    }
  };

  const handleAddComment = async () => {
    if (!document || !commentText.trim()) return;
    setSubmittingComment(true);
    try {
      const newComment = await documentsApi.addComment(document.id, commentText.trim());
      setDocument({
        ...document,
        comments: [...(document.comments || []), newComment],
      });
      setCommentText('');
    } catch (error: unknown) {
      showAlert('ຜິດພາດ', extractApiErrorMessage(error, 'ບໍ່ສາມາດສົ່ງຄຳເຫັນໄດ້'));
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleToggleRequestSignature = async () => {
    const nextOpen = !showSigners;
    setShowSigners(nextOpen);
    if (nextOpen && signers.length === 0) {
      try {
        const list = await signaturesApi.getSigners();
        setSigners(Array.isArray(list) ? list : []);
      } catch (error: unknown) {
        showAlert('ຜິດພາດ', extractApiErrorMessage(error, 'ບໍ່ສາມາດໂຫຼດລາຍຊື່ຜູ້ເຊັນໄດ້'));
      }
    }
  };

  const handleSendSignatureRequest = async () => {
    if (!document || !selectedSignerId) {
      showAlert('ແຈ້ງເຕືອນ', 'ກະລຸນາເລືອກຜູ້ເຊັນເອກະສານ');
      return;
    }
    setSendingRequest(true);
    try {
      await signaturesApi.createSignatureRequest(
        document.id,
        selectedSignerId,
        requestMessage.trim()
      );
      showAlert('ສຳເລັດ', 'ສົ່ງຄຳຂໍເຊັນເອກະສານຮຽບຮ້ອຍແລ້ວ');
      setShowSigners(false);
      setSelectedSignerId(null);
      setRequestMessage('');
    } catch (error: unknown) {
      showAlert('ຜິດພາດ', extractApiErrorMessage(error, 'ບໍ່ສາມາດສົ່ງຄຳຂໍເຊັນໄດ້'));
    } finally {
      setSendingRequest(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (errorMessage || !document) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>{errorMessage || 'ບໍ່ພົບເອກະສານ'}</Text>
        <Button title="ລອງໃໝ່" onPress={loadDetail} />
      </View>
    );
  }

  const authorName = document.author?.fullName || document.author?.username || '-';
  const formattedDate = new Date(document.updatedAt).toLocaleDateString('lo-LA');

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <Text style={styles.title}>{document.title}</Text>
          <TouchableOpacity onPress={handleToggleFavorite} style={styles.favButton}>
            <Star
              size={22}
              color={document.isFavorite ? colors.warning : colors.textMuted}
              fill={document.isFavorite ? colors.warning : 'transparent'}
            />
          </TouchableOpacity>
        </View>
        <Text style={styles.docNumber}>{document.fileName}</Text>

        {Boolean(document.description) && (
          <Text style={styles.description}>{document.description}</Text>
        )}

        <View style={styles.divider} />

        <View style={styles.row}>
          <Text style={styles.label}>ສະຖານະ:</Text>
          <Text style={styles.value}>{document.statusDisplay || document.status}</Text>
        </View>

        <View style={styles.row}>
          <Text style={styles.label}>ລະດັບຄວາມລັບ:</Text>
          <Text style={styles.value}>
            {document.confidentialityDisplay || document.confidentiality || '-'}
          </Text>
        </View>

        <View style={styles.row}>
          <Text style={styles.label}>ໝວດໝູ່:</Text>
          <Text style={styles.value}>{document.category?.name || '-'}</Text>
        </View>

        <View style={styles.row}>
          <Text style={styles.label}>ພະແນກ:</Text>
          <Text style={styles.value}>{document.department?.name || 'ທົ່ວອົງກອນ'}</Text>
        </View>

        <View style={styles.row}>
          <Text style={styles.label}>ຂະໜາດ:</Text>
          <Text style={styles.value}>
            {document.fileSize} ({document.fileExtension.toUpperCase()})
          </Text>
        </View>

        <View style={styles.row}>
          <Text style={styles.label}>ອັບເດດລ່າສຸດ:</Text>
          <Text style={styles.value}>{formattedDate}</Text>
        </View>

        <View style={styles.row}>
          <Text style={styles.label}>ຜູ້ສ້າງ:</Text>
          <Text style={styles.value}>{authorName}</Text>
        </View>
      </View>

      <View style={styles.actionsGroup}>
        <Button
          title="ເປີດເບິ່ງ / ດາວໂຫຼດເອກະສານ"
          onPress={handleOpenFile}
          loading={downloading}
          style={styles.actionButton}
        />
        <Button
          title="ສົ່ງຄຳຂໍເຊັນເອກະສານ"
          variant="outline"
          onPress={handleToggleRequestSignature}
          style={styles.actionButton}
        />
      </View>

      {showSigners && (
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Send size={16} color={colors.primary} />
            <Text style={styles.sectionTitle}>ເລືອກຜູ້ເຊັນເອກະສານ</Text>
          </View>
          {signers.length === 0 ? (
            <Text style={styles.mutedText}>ບໍ່ພົບລາຍຊື່ຜູ້ເຊັນ</Text>
          ) : (
            <View style={styles.signerList}>
              {signers.map((signer) => {
                const isSelected = selectedSignerId === signer.id;
                return (
                  <TouchableOpacity
                    key={signer.id}
                    style={[styles.signerItem, isSelected && styles.signerItemActive]}
                    onPress={() => setSelectedSignerId(signer.id)}
                  >
                    <Text style={[styles.signerName, isSelected && styles.signerNameActive]}>
                      {signer.fullName}
                    </Text>
                    <Text style={styles.signerMeta}>
                      {signer.role}
                      {signer.department ? ` • ${signer.department}` : ''}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
          <Input
            label="ຂໍ້ຄວາມເຖິງຜູ້ເຊັນ (ຖ້າມີ)"
            placeholder="ລະບຸລາຍລະອຽດ..."
            value={requestMessage}
            onChangeText={setRequestMessage}
          />
          <Button
            title="ຢືນຢັນສົ່ງຄຳຂໍເຊັນ"
            onPress={handleSendSignatureRequest}
            loading={sendingRequest}
          />
        </View>
      )}

      {/* Versions */}
      {document.versions && document.versions.length > 0 && (
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Download size={16} color={colors.primary} />
            <Text style={styles.sectionTitle}>ປະຫວັດສະບັບ ({document.versions.length})</Text>
          </View>
          {document.versions.map((ver) => (
            <View key={ver.id} style={styles.listItem}>
              <Text style={styles.listItemTitle}>
                v{ver.versionNumber} • {ver.fileName} ({ver.fileSize})
              </Text>
              {Boolean(ver.note) && <Text style={styles.mutedText}>{ver.note}</Text>}
            </View>
          ))}
        </View>
      )}

      {/* Comments */}
      <View style={styles.card}>
        <View style={styles.sectionHeader}>
          <MessageSquare size={16} color={colors.primary} />
          <Text style={styles.sectionTitle}>ຄຳເຫັນ ({document.comments?.length || 0})</Text>
        </View>

        {document.comments?.map((c) => (
          <View key={c.id} style={styles.listItem}>
            <Text style={styles.listItemTitle}>{c.user?.fullName || c.user?.username}</Text>
            <Text style={styles.commentBody}>{c.comment}</Text>
          </View>
        ))}

        <Input
          placeholder="ຂຽນຄຳເຫັນ..."
          value={commentText}
          onChangeText={setCommentText}
          style={styles.commentInput}
        />
        <Button
          title="ສົ່ງຄຳເຫັນ"
          variant="secondary"
          onPress={handleAddComment}
          loading={submittingComment}
          disabled={!commentText.trim()}
        />
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: 16,
    gap: 12,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: colors.background,
  },
  errorText: {
    color: colors.danger,
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 12,
  },
  card: {
    backgroundColor: colors.surface,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  title: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
    lineHeight: 26,
  },
  favButton: {
    padding: 4,
  },
  docNumber: {
    fontSize: 13,
    color: colors.textMuted,
    marginTop: 4,
  },
  description: {
    fontSize: 14,
    color: colors.textSecondary,
    marginTop: 8,
    lineHeight: 20,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 14,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
    gap: 12,
  },
  label: {
    fontSize: 14,
    color: colors.textMuted,
  },
  value: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.text,
    flexShrink: 1,
    textAlign: 'right',
  },
  actionsGroup: {
    gap: 10,
  },
  actionButton: {
    marginTop: 0,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  signerList: {
    gap: 8,
    marginBottom: 12,
  },
  signerItem: {
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  signerItemActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  signerName: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  signerNameActive: {
    color: colors.primary,
  },
  signerMeta: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 2,
  },
  listItem: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  listItemTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
  },
  commentBody: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 2,
    lineHeight: 20,
  },
  mutedText: {
    fontSize: 13,
    color: colors.textMuted,
  },
  commentInput: {
    marginTop: 10,
  },
});

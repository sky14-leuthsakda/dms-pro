import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  Platform,
  Switch,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import {
  Download,
  Edit3,
  MessageSquare,
  Send,
  Share2,
  Star,
  Trash2,
} from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { documentsApi } from '../../services/api/documents.api';
import { signaturesApi } from '../../services/api/signatures.api';
import { extractApiErrorMessage } from '../../services/api/client';
import { handleWebBlobAction } from '../../services/webFileHelper';
import { showAlert, showConfirm } from '../../services/alertHelper';
import type {
  ConfidentialityLevel,
  DocumentDetail,
  DocumentShareResponse,
  DocumentStatus,
  SignerOption,
} from '../../types/document';
import type { DocumentStackParamList } from '../../navigation/types';
import { colors, fontFamilies, radii, spacing, textStyles } from '../../theme';

type DocumentDetailRouteProp = RouteProp<DocumentStackParamList, 'DocumentDetail'>;

const STATUS_OPTIONS: { value: DocumentStatus; label: string }[] = [
  { value: 'draft', label: 'ສະບັບຮ່າງ' },
  { value: 'review', label: 'ລໍຖ້າກວດສອບ' },
  { value: 'approved', label: 'ອະນຸມັດແລ້ວ' },
  { value: 'archived', label: 'ເກັບມ້ຽນ' },
];

const CONFIDENTIALITY_OPTIONS: { value: ConfidentialityLevel; label: string }[] = [
  { value: 'public', label: 'ສາທາລະນະ' },
  { value: 'internal', label: 'ພາຍໃນພະແນກ' },
  { value: 'confidential', label: 'ຄວາມລັບ' },
  { value: 'restricted', label: 'ຈຳກັດສິດ' },
];

export const DocumentDetailScreen = () => {
  const navigation = useNavigation();
  const route = useRoute<DocumentDetailRouteProp>();
  const { user } = useAuth();
  const documentId = route.params?.id;

  const [document, setDocument] = useState<DocumentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadingVersionId, setDownloadingVersionId] = useState<number | null>(null);

  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [deletingCommentId, setDeletingCommentId] = useState<number | null>(null);

  const [showSigners, setShowSigners] = useState(false);
  const [signers, setSigners] = useState<SignerOption[]>([]);
  const [selectedSignerId, setSelectedSignerId] = useState<number | null>(null);
  const [requestMessage, setRequestMessage] = useState('');
  const [sendingRequest, setSendingRequest] = useState(false);

  // Edit metadata panel state
  const [showEditPanel, setShowEditPanel] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editStatus, setEditStatus] = useState<DocumentStatus>('draft');
  const [editConfidentiality, setEditConfidentiality] =
    useState<ConfidentialityLevel>('internal');
  const [savingEdit, setSavingEdit] = useState(false);

  // Share link generator panel state
  const [showSharePanel, setShowSharePanel] = useState(false);
  const [allowDownload, setAllowDownload] = useState(false);
  const [expiresInDaysInput, setExpiresInDaysInput] = useState('');
  const [creatingShare, setCreatingShare] = useState(false);
  const [shareResult, setShareResult] = useState<DocumentShareResponse | null>(null);

  const [deletingDoc, setDeletingDoc] = useState(false);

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
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void loadDetail();
      }
    });
    return () => {
      cancelled = true;
    };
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

  const handleDownloadVersion = async (versionId: number, fileName: string) => {
    if (!document) return;
    if (Platform.OS !== 'web') {
      showAlert(
        'ແຈ້ງເຕືອນ',
        'ການເປີດໄຟລ໌ແບບເຂົ້າລະຫັດໃນ Android/iOS ຕ້ອງການ expo-file-system ແລະ expo-sharing ກ່ອນ (ປະຈຸບັນຮອງຮັບເທິງ Web Browser)'
      );
      return;
    }

    setDownloadingVersionId(versionId);
    try {
      const blob = await documentsApi.downloadVersionFileBlob(document.id, versionId, true);
      handleWebBlobAction(blob, { download: true, fileName });
    } catch (error: unknown) {
      showAlert('ຜິດພາດ', extractApiErrorMessage(error, 'ບໍ່ສາມາດດາວໂຫຼດສະບັບເອກະສານໄດ້'));
    } finally {
      setDownloadingVersionId(null);
    }
  };

  const handleOpenEdit = () => {
    if (!document) return;
    setEditTitle(document.title);
    setEditDescription(document.description || '');
    setEditStatus(document.status);
    setEditConfidentiality(document.confidentiality || 'internal');
    setShowEditPanel((prev) => !prev);
  };

  const handleSaveEdit = async () => {
    if (!document) return;
    if (!editTitle.trim()) {
      showAlert('ແຈ້ງເຕືອນ', 'ກະລຸນາປ້ອນຫົວຂໍ້ເອກະສານ');
      return;
    }

    setSavingEdit(true);
    try {
      const updated = await documentsApi.updateDocument(document.id, {
        title: editTitle.trim(),
        description: editDescription.trim(),
        status: editStatus,
        confidentiality: editConfidentiality,
      });
      setDocument(updated);
      setShowEditPanel(false);
      showAlert('ສຳເລັດ', 'ອັບເດດຂໍ້ມູນເອກະສານຮຽບຮ້ອຍແລ້ວ');
    } catch (error: unknown) {
      showAlert('ຜິດພາດ', extractApiErrorMessage(error, 'ບໍ່ສາມາດແກ້ໄຂເອກະສານໄດ້'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteDocument = () => {
    if (!document) return;
    showConfirm(
      'ຍ້າຍໄປຖັງຂີ້ເຫຍື້ອ',
      `ທ່ານແນ່ໃຈບໍ່ວ່າຕ້ອງການຍ້າຍ "${document.title}" ໄປຖັງຂີ້ເຫຍື້ອ?`,
      'ຢືນຢັນລຶບ',
      async () => {
        setDeletingDoc(true);
        try {
          await documentsApi.deleteDocument(document.id);
          showAlert('ສຳເລັດ', 'ຍ້າຍເອກະສານໄປຖັງຂີ້ເຫຍື້ອແລ້ວ', () => {
            navigation.goBack();
          });
        } catch (error: unknown) {
          showAlert('ຜິດພາດ', extractApiErrorMessage(error, 'ບໍ່ສາມາດລຶບເອກະສານໄດ້'));
        } finally {
          setDeletingDoc(false);
        }
      },
      true
    );
  };

  const handleCreateShareLink = async () => {
    if (!document) return;
    const rawDays = expiresInDaysInput.trim();
    let expiresInDays: number | null = null;

    if (rawDays !== '') {
      const parsed = Number(rawDays);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 365) {
        showAlert(
          'ຂໍ້ມູນບໍ່ຖືກຕ້ອງ',
          'ຈຳນວນວັນໝົດອາຍຸຕ້ອງເປັນຈຳນວນເຕັມລະຫວ່າງ 1 ຫາ 365 ວັນ'
        );
        return;
      }
      expiresInDays = parsed;
    }

    setCreatingShare(true);
    try {
      const res = await documentsApi.createShareLink(document.id, {
        allowDownload,
        expiresInDays,
      });
      setShareResult(res);
      showAlert('ສຳເລັດ', 'ສ້າງລິ້ງແບ່ງປັນເອກະສານຮຽບຮ້ອຍແລ້ວ');
    } catch (error: unknown) {
      showAlert('ຜິດພາດ', extractApiErrorMessage(error, 'ບໍ່ສາມາດສ້າງລິ້ງແບ່ງປັນໄດ້'));
    } finally {
      setCreatingShare(false);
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

  const handleDeleteComment = (commentId: number) => {
    if (!document) return;
    showConfirm(
      'ລຶບຄຳເຫັນ',
      'ທ່ານແນ່ໃຈບໍ່ວ່າຕ້ອງການລຶບຄຳເຫັນນີ້?',
      'ລຶບ',
      async () => {
        setDeletingCommentId(commentId);
        try {
          await documentsApi.deleteComment(commentId);
          setDocument((prev) =>
            prev
              ? {
                  ...prev,
                  comments: (prev.comments || []).filter((c) => c.id !== commentId),
                }
              : prev
          );
        } catch (error: unknown) {
          showAlert('ຜິດພາດ', extractApiErrorMessage(error, 'ບໍ່ສາມາດລຶບຄຳເຫັນໄດ້'));
        } finally {
          setDeletingCommentId(null);
        }
      },
      true
    );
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

        {(document.canEdit || document.canShare || document.canDelete) && (
          <View style={styles.secondaryActionsRow}>
            {document.canEdit && (
              <TouchableOpacity
                style={styles.secondaryActionBtn}
                onPress={handleOpenEdit}
                activeOpacity={0.75}
              >
                <Edit3 size={16} color={colors.primary} />
                <Text style={styles.secondaryActionText}>ແກ້ໄຂຂໍ້ມູນ</Text>
              </TouchableOpacity>
            )}
            {document.canShare && (
              <TouchableOpacity
                style={styles.secondaryActionBtn}
                onPress={() => setShowSharePanel((prev) => !prev)}
                activeOpacity={0.75}
              >
                <Share2 size={16} color={colors.primary} />
                <Text style={styles.secondaryActionText}>ແບ່ງປັນລິ້ງ</Text>
              </TouchableOpacity>
            )}
            {document.canDelete && (
              <TouchableOpacity
                style={[styles.secondaryActionBtn, styles.dangerActionBtn]}
                onPress={handleDeleteDocument}
                disabled={deletingDoc}
                activeOpacity={0.75}
              >
                {deletingDoc ? (
                  <ActivityIndicator size="small" color={colors.danger} />
                ) : (
                  <>
                    <Trash2 size={16} color={colors.danger} />
                    <Text style={[styles.secondaryActionText, styles.dangerActionText]}>
                      ລຶບລົງຖັງ
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>

      {/* Edit Document Panel */}
      {document.canEdit && showEditPanel && (
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Edit3 size={16} color={colors.primary} />
            <Text style={styles.sectionTitle}>ແກ້ໄຂຂໍ້ມູນເອກະສານ</Text>
          </View>

          <Input
            label="ຫົວຂໍ້ເອກະສານ *"
            value={editTitle}
            onChangeText={setEditTitle}
            placeholder="ປ້ອນຫົວຂໍ້..."
          />

          <Input
            label="ຄຳອະທິບາຍ"
            value={editDescription}
            onChangeText={setEditDescription}
            placeholder="ປ້ອນຄຳອະທິບາຍ..."
            multiline
          />

          <Text style={styles.fieldLabel}>ສະຖານະ</Text>
          <View style={styles.chipsRow}>
            {STATUS_OPTIONS.map((opt) => {
              const isSelected = editStatus === opt.value;
              return (
                <TouchableOpacity
                  key={opt.value}
                  style={[styles.chip, isSelected && styles.chipActive]}
                  onPress={() => setEditStatus(opt.value)}
                >
                  <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.fieldLabel}>ລະດັບຄວາມລັບ</Text>
          <View style={styles.chipsRow}>
            {CONFIDENTIALITY_OPTIONS.map((opt) => {
              const isSelected = editConfidentiality === opt.value;
              return (
                <TouchableOpacity
                  key={opt.value}
                  style={[styles.chip, isSelected && styles.chipActive]}
                  onPress={() => setEditConfidentiality(opt.value)}
                >
                  <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.panelActions}>
            <Button
              title="ຍົກເລີກ"
              variant="outline"
              onPress={() => setShowEditPanel(false)}
              style={styles.halfBtn}
            />
            <Button
              title="ບັນທຶກການແກ້ໄຂ"
              onPress={handleSaveEdit}
              loading={savingEdit}
              style={styles.halfBtn}
            />
          </View>
        </View>
      )}

      {/* Share Link Panel */}
      {document.canShare && showSharePanel && (
        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Share2 size={16} color={colors.primary} />
            <Text style={styles.sectionTitle}>ສ້າງລິ້ງແບ່ງປັນເອກະສານ</Text>
          </View>

          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>ອະນຸຍາດໃຫ້ດາວໂຫຼດໄຟລ໌</Text>
            <Switch
              value={allowDownload}
              onValueChange={setAllowDownload}
              trackColor={{ false: colors.border, true: colors.primaryLight }}
              thumbColor={allowDownload ? colors.primary : colors.textMuted}
            />
          </View>

          <Input
            label="ຈຳນວນວັນໝົດອາຍຸ (1 - 365 ຫຼື ປະວ່າງຖ້າບໍ່ໝົດອາຍຸ)"
            placeholder="ເຊັ່ນ: 7"
            value={expiresInDaysInput}
            onChangeText={(text) => setExpiresInDaysInput(text.replace(/[^0-9]/g, ''))}
            keyboardType="number-pad"
          />

          <Button
            title="ສ້າງລິ້ງແບ່ງປັນ"
            onPress={handleCreateShareLink}
            loading={creatingShare}
          />

          {shareResult && (
            <View style={styles.shareResultBox}>
              <Text style={styles.shareResultTitle}>ລິ້ງແບ່ງປັນທີ່ສ້າງສຳເລັດ:</Text>
              <Text style={styles.shareResultUrl} selectable>
                {shareResult.sharePath}
              </Text>
              <Text style={styles.mutedText}>
                ສິດດາວໂຫຼດ: {shareResult.allowDownload ? 'ອະນຸຍາດ' : 'ເບິ່ງເທົ່ານັ້ນ'}
                {shareResult.expiresAt
                  ? ` • ໝົດອາຍຸ: ${new Date(shareResult.expiresAt).toLocaleDateString('lo-LA')}`
                  : ' • ບໍ່ມີກຳນົດໝົດອາຍຸ'}
              </Text>
            </View>
          )}
        </View>
      )}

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
            <View key={ver.id} style={styles.versionRow}>
              <View style={styles.versionInfo}>
                <Text style={styles.listItemTitle}>
                  v{ver.versionNumber} • {ver.fileName} ({ver.fileSize})
                </Text>
                {Boolean(ver.note) && <Text style={styles.mutedText}>{ver.note}</Text>}
              </View>
              <TouchableOpacity
                style={styles.versionDownloadBtn}
                onPress={() => handleDownloadVersion(ver.id, ver.fileName)}
                disabled={downloadingVersionId === ver.id}
                accessibilityLabel="ດາວໂຫຼດສະບັບນີ້"
              >
                {downloadingVersionId === ver.id ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Download size={16} color={colors.primary} />
                )}
              </TouchableOpacity>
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

        {document.comments?.map((c) => {
          const canDeleteComment = c.user?.id === user?.id || user?.role === 'admin';
          return (
            <View key={c.id} style={styles.commentRow}>
              <View style={styles.commentContent}>
                <Text style={styles.listItemTitle}>{c.user?.fullName || c.user?.username}</Text>
                <Text style={styles.commentBody}>{c.comment}</Text>
              </View>
              {canDeleteComment && (
                <TouchableOpacity
                  style={styles.commentDeleteBtn}
                  onPress={() => handleDeleteComment(c.id)}
                  disabled={deletingCommentId === c.id}
                  accessibilityLabel="ລຶບຄຳເຫັນ"
                >
                  {deletingCommentId === c.id ? (
                    <ActivityIndicator size="small" color={colors.danger} />
                  ) : (
                    <Trash2 size={16} color={colors.danger} />
                  )}
                </TouchableOpacity>
              )}
            </View>
          );
        })}

        <Input
          placeholder="ຂຽນຄຳເຫັນ..."
          value={commentText}
          onChangeText={setCommentText}
          containerStyle={styles.commentInput}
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
    padding: spacing.base,
    gap: spacing.md,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    backgroundColor: colors.background,
  },
  errorText: {
    ...textStyles.body,
    fontSize: 14,
    color: colors.danger,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  card: {
    backgroundColor: colors.surface,
    padding: spacing.base,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  title: {
    flex: 1,
    ...textStyles.h3,
    fontSize: 18,
    color: colors.textPrimary,
  },
  favButton: {
    padding: spacing.xs,
  },
  docNumber: {
    ...textStyles.caption,
    fontSize: 13,
    color: colors.textSubtle,
    marginTop: spacing.xs,
  },
  description: {
    ...textStyles.body,
    fontSize: 14,
    color: colors.textSecondary,
    marginTop: spacing.sm,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 14,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
    gap: spacing.md,
  },
  label: {
    ...textStyles.body,
    fontSize: 14,
    color: colors.textSubtle,
  },
  value: {
    ...textStyles.bodyMedium,
    fontSize: 14,
    color: colors.textPrimary,
    flexShrink: 1,
    textAlign: 'right',
  },
  actionsGroup: {
    gap: 10,
  },
  actionButton: {
    marginTop: 0,
  },
  secondaryActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  secondaryActionBtn: {
    flex: 1,
    minWidth: '30%',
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
  secondaryActionText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 13,
    lineHeight: 20,
    color: colors.primary,
  },
  dangerActionBtn: {
    borderColor: colors.danger,
    backgroundColor: colors.dangerLight,
  },
  dangerActionText: {
    color: colors.danger,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: 10,
  },
  sectionTitle: {
    ...textStyles.bodySemiBold,
    color: colors.textPrimary,
  },
  fieldLabel: {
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
    marginBottom: spacing.base,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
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
  panelActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  halfBtn: {
    flex: 1,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  switchLabel: {
    ...textStyles.body,
    fontSize: 14,
    color: colors.textPrimary,
    flex: 1,
  },
  shareResultBox: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.primary,
    gap: spacing.xs,
  },
  shareResultTitle: {
    ...textStyles.bodySemiBold,
    fontSize: 13,
    color: colors.primary,
  },
  shareResultUrl: {
    fontFamily: fontFamilies.latinMedium,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textPrimary,
  },
  signerList: {
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  signerItem: {
    padding: 10,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  signerItemActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  signerName: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 14,
    lineHeight: 22,
    color: colors.textPrimary,
  },
  signerNameActive: {
    color: colors.primary,
  },
  signerMeta: {
    ...textStyles.caption,
    color: colors.textSubtle,
    marginTop: 2,
  },
  versionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  versionInfo: {
    flex: 1,
  },
  versionDownloadBtn: {
    padding: spacing.sm,
    borderRadius: radii.sm,
    backgroundColor: colors.primaryLight,
  },
  commentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  commentContent: {
    flex: 1,
  },
  commentDeleteBtn: {
    padding: spacing.xs,
  },
  listItemTitle: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textPrimary,
  },
  commentBody: {
    ...textStyles.body,
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 2,
  },
  mutedText: {
    ...textStyles.caption,
    fontSize: 13,
    color: colors.textSubtle,
  },
  commentInput: {
    marginTop: 10,
  },
});

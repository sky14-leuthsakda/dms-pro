import React, { useState, useEffect, useCallback } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import {
  Building2,
  Calendar,
  Download,
  Edit3,
  Eye,
  FileText,
  HardDrive,
  PenTool,
  Send,
  Share2,
  Star,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { SectionHeader } from '../../components/common/SectionHeader';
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
import type { RootStackParamList } from '../../navigation/types';
import {
  colors,
  fontFamilies,
  radii,
  shadows,
  spacing,
  textStyles,
} from '../../theme';

type DocumentDetailRouteProp = RouteProp<RootStackParamList, 'DocumentDetail'>;
type ActiveSheet = 'sign' | 'edit' | 'share' | null;

const STATUS_OPTIONS: { value: DocumentStatus; label: string }[] = [
  { value: 'draft', label: 'ສະບັບຮ່າງ' },
  { value: 'review', label: 'ລໍຖ້າກວດສອບ' },
  { value: 'approved', label: 'ອະນຸມັດແລ້ວ' },
  { value: 'archived', label: 'ເກັບມ້ຽນ' },
];

const CONFIDENTIALITY_OPTIONS: {
  value: ConfidentialityLevel;
  label: string;
}[] = [
  { value: 'public', label: 'ທົ່ວອົງກອນ' },
  { value: 'internal', label: 'ພາຍໃນພະແນກ' },
  { value: 'confidential', label: 'ຄວາມລັບ' },
  { value: 'restricted', label: 'ຈຳກັດສິດ' },
];

const getStatusTone = (status: DocumentStatus) => {
  switch (status) {
    case 'approved':
      return { bg: colors.successLight, text: colors.success };
    case 'review':
      return { bg: colors.warningLight, text: colors.warning };
    case 'archived':
      return { bg: colors.background, text: colors.textSubtle };
    default:
      return { bg: colors.primaryLight, text: colors.primary };
  }
};

export const DocumentDetailScreen = () => {
  const navigation = useNavigation();
  const route = useRoute<DocumentDetailRouteProp>();
  const { user } = useAuth();
  const documentId = route.params?.id;

  const [document, setDocument] = useState<DocumentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadingVersionId, setDownloadingVersionId] = useState<number | null>(
    null
  );

  const [activeSheet, setActiveSheet] = useState<ActiveSheet>(null);

  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [deletingCommentId, setDeletingCommentId] = useState<number | null>(null);

  const [signers, setSigners] = useState<SignerOption[]>([]);
  const [loadingSigners, setLoadingSigners] = useState(false);
  const [selectedSignerId, setSelectedSignerId] = useState<number | null>(null);
  const [requestMessage, setRequestMessage] = useState('');
  const [sendingRequest, setSendingRequest] = useState(false);

  // Edit metadata modal state
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editStatus, setEditStatus] = useState<DocumentStatus>('draft');
  const [editConfidentiality, setEditConfidentiality] =
    useState<ConfidentialityLevel>('internal');
  const [savingEdit, setSavingEdit] = useState(false);

  // Share link modal state
  const [allowDownload, setAllowDownload] = useState(false);
  const [expiresInDaysInput, setExpiresInDaysInput] = useState('');
  const [creatingShare, setCreatingShare] = useState(false);
  const [shareResult, setShareResult] = useState<DocumentShareResponse | null>(
    null
  );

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
      setErrorMessage(
        extractApiErrorMessage(error, 'ບໍ່ສາມາດໂຫຼດລາຍລະອຽດເອກະສານໄດ້')
      );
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
      showAlert(
        'ຜິດພາດ',
        extractApiErrorMessage(error, 'ບໍ່ສາມາດປັບປຸງລາຍການໂປດໄດ້')
      );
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
      handleWebBlobAction(blob, {
        download: false,
        fileName: document.fileName,
      });
    } catch (error: unknown) {
      showAlert(
        'ຜິດພາດ',
        extractApiErrorMessage(error, 'ບໍ່ສາມາດດາວໂຫຼດໄຟລ໌ເອກະສານໄດ້')
      );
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
      const blob = await documentsApi.downloadVersionFileBlob(
        document.id,
        versionId,
        true
      );
      handleWebBlobAction(blob, { download: true, fileName });
    } catch (error: unknown) {
      showAlert(
        'ຜິດພາດ',
        extractApiErrorMessage(error, 'ບໍ່ສາມາດດາວໂຫຼດສະບັບເອກະສານໄດ້')
      );
    } finally {
      setDownloadingVersionId(null);
    }
  };

  const openEditSheet = () => {
    if (!document) return;
    setEditTitle(document.title);
    setEditDescription(document.description || '');
    setEditStatus(document.status);
    setEditConfidentiality(document.confidentiality || 'internal');
    setActiveSheet('edit');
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
      setActiveSheet(null);
      showAlert('ສຳເລັດ', 'ອັບເດດຂໍ້ມູນເອກະສານຮຽບຮ້ອຍແລ້ວ');
    } catch (error: unknown) {
      showAlert(
        'ຜິດພາດ',
        extractApiErrorMessage(error, 'ບໍ່ສາມາດແກ້ໄຂເອກະສານໄດ້')
      );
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
          showAlert(
            'ຜິດພາດ',
            extractApiErrorMessage(error, 'ບໍ່ສາມາດລຶບເອກະສານໄດ້')
          );
        } finally {
          setDeletingDoc(false);
        }
      },
      true,
      'trash'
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
      showAlert(
        'ຜິດພາດ',
        extractApiErrorMessage(error, 'ບໍ່ສາມາດສ້າງລິ້ງແບ່ງປັນໄດ້')
      );
    } finally {
      setCreatingShare(false);
    }
  };

  const handleAddComment = async () => {
    if (!document || !commentText.trim()) return;
    setSubmittingComment(true);
    try {
      const newComment = await documentsApi.addComment(
        document.id,
        commentText.trim()
      );
      setDocument({
        ...document,
        comments: [...(document.comments || []), newComment],
      });
      setCommentText('');
    } catch (error: unknown) {
      showAlert(
        'ຜິດພາດ',
        extractApiErrorMessage(error, 'ບໍ່ສາມາດສົ່ງຄຳເຫັນໄດ້')
      );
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
                  comments: (prev.comments || []).filter(
                    (c) => c.id !== commentId
                  ),
                }
              : prev
          );
        } catch (error: unknown) {
          showAlert(
            'ຜິດພາດ',
            extractApiErrorMessage(error, 'ບໍ່ສາມາດລຶບຄຳເຫັນໄດ້')
          );
        } finally {
          setDeletingCommentId(null);
        }
      },
      true
    );
  };

  const openSignatureSheet = async () => {
    setActiveSheet('sign');
    if (signers.length === 0) {
      setLoadingSigners(true);
      try {
        const list = await signaturesApi.getSigners();
        setSigners(Array.isArray(list) ? list : []);
      } catch (error: unknown) {
        showAlert(
          'ຜິດພາດ',
          extractApiErrorMessage(error, 'ບໍ່ສາມາດໂຫຼດລາຍຊື່ຜູ້ເຊັນໄດ້')
        );
      } finally {
        setLoadingSigners(false);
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
      setActiveSheet(null);
      setSelectedSignerId(null);
      setRequestMessage('');
    } catch (error: unknown) {
      showAlert(
        'ຜິດພາດ',
        extractApiErrorMessage(error, 'ບໍ່ສາມາດສົ່ງຄຳຂໍເຊັນໄດ້')
      );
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

  const authorName =
    document.author?.fullName || document.author?.username || '-';
  const formattedDate = new Date(document.updatedAt).toLocaleDateString('lo-LA');
  const statusTone = getStatusTone(document.status);
  const statusLabel =
    STATUS_OPTIONS.find((s) => s.value === document.status)?.label ||
    document.statusDisplay ||
    document.status;
  const confLabel =
    CONFIDENTIALITY_OPTIONS.find((c) => c.value === document.confidentiality)
      ?.label ||
    document.confidentialityDisplay ||
    'ພາຍໃນພະແນກ';

  return (
    <View style={styles.screen}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Hero File Spotlight Card */}
        <View style={styles.card}>
          <View style={styles.heroHeader}>
            <View style={styles.extBadgeBox}>
              <FileText size={20} color={colors.primary} />
              <Text style={styles.extBadgeText}>
                {(document.fileExtension || 'FILE').toUpperCase()}
              </Text>
            </View>

            <View style={styles.heroTitleWrap}>
              <Text style={styles.title}>{document.title}</Text>
              <View style={styles.badgesRow}>
                <View
                  style={[styles.pillBadge, { backgroundColor: statusTone.bg }]}
                >
                  <Text
                    style={[styles.pillBadgeText, { color: statusTone.text }]}
                  >
                    {statusLabel}
                  </Text>
                </View>

                <View
                  style={[
                    styles.pillBadge,
                    { backgroundColor: colors.infoLight },
                  ]}
                >
                  <Text style={[styles.pillBadgeText, { color: colors.info }]}>
                    {confLabel}
                  </Text>
                </View>

                {Boolean(document.category?.name) && (
                  <View
                    style={[
                      styles.pillBadge,
                      { backgroundColor: colors.background },
                    ]}
                  >
                    <Text
                      style={[
                        styles.pillBadgeText,
                        { color: colors.textSecondary },
                      ]}
                    >
                      {document.category?.name}
                    </Text>
                  </View>
                )}
              </View>
            </View>

            <TouchableOpacity
              onPress={handleToggleFavorite}
              style={styles.favButton}
              accessibilityLabel="ລາຍການໂປດ"
            >
              <Star
                size={21}
                color={document.isFavorite ? colors.warning : colors.textMuted}
                fill={document.isFavorite ? colors.warning : 'transparent'}
              />
            </TouchableOpacity>
          </View>

          {Boolean(document.description) && (
            <View style={styles.descriptionBox}>
              <Text style={styles.description}>{document.description}</Text>
            </View>
          )}

          {/* 2x2 Clean Metadata Grid */}
          <View style={styles.metaGrid}>
            <View style={styles.metaTile}>
              <View style={styles.metaLabelRow}>
                <UserIcon size={13} color={colors.textSubtle} />
                <Text style={styles.metaLabel}>ຜູ້ສ້າງ</Text>
              </View>
              <Text style={styles.metaValue} numberOfLines={1}>
                {authorName}
              </Text>
            </View>

            <View style={styles.metaTile}>
              <View style={styles.metaLabelRow}>
                <Building2 size={13} color={colors.textSubtle} />
                <Text style={styles.metaLabel}>ພະແນກ</Text>
              </View>
              <Text style={styles.metaValue} numberOfLines={1}>
                {document.department?.name || 'ທົ່ວອົງກອນ'}
              </Text>
            </View>

            <View style={styles.metaTile}>
              <View style={styles.metaLabelRow}>
                <HardDrive size={13} color={colors.textSubtle} />
                <Text style={styles.metaLabel}>ຂະໜາດໄຟລ໌</Text>
              </View>
              <Text style={styles.metaValue} numberOfLines={1}>
                {document.fileSize}
              </Text>
            </View>

            <View style={styles.metaTile}>
              <View style={styles.metaLabelRow}>
                <Calendar size={13} color={colors.textSubtle} />
                <Text style={styles.metaLabel}>ອັບເດດລ່າສຸດ</Text>
              </View>
              <Text style={styles.metaValue} numberOfLines={1}>
                {formattedDate}
              </Text>
            </View>
          </View>

          {/* Interactive File Attachment Bar */}
          <TouchableOpacity
            style={styles.fileBar}
            onPress={handleOpenFile}
            disabled={downloading}
            activeOpacity={0.8}
          >
            <View style={styles.fileBarLeft}>
              <View style={styles.fileBarIcon}>
                {downloading ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <Eye size={17} color={colors.onPrimary} />
                )}
              </View>
              <View style={styles.fileBarTextWrap}>
                <Text style={styles.fileBarAction}>
                  {downloading ? 'ກຳລັງໂຫຼດໄຟລ໌...' : 'ເປີດເບິ່ງ / ດາວໂຫຼດເອກະສານ'}
                </Text>
                <Text style={styles.fileBarName} numberOfLines={1}>
                  {document.fileName}
                </Text>
              </View>
            </View>
            <Download size={18} color={colors.primary} />
          </TouchableOpacity>
        </View>

        {/* Quick Actions Strip */}
        <View style={styles.quickActionsBar}>
          <TouchableOpacity
            style={styles.quickActionCard}
            onPress={openSignatureSheet}
            activeOpacity={0.78}
          >
            <View
              style={[
                styles.quickActionIcon,
                { backgroundColor: colors.warningLight },
              ]}
            >
              <PenTool size={18} color={colors.warning} />
            </View>
            <Text style={styles.quickActionLabel} numberOfLines={1}>
              ຂໍລາຍເຊັນ
            </Text>
          </TouchableOpacity>

          {document.canShare && (
            <TouchableOpacity
              style={styles.quickActionCard}
              onPress={() => setActiveSheet('share')}
              activeOpacity={0.78}
            >
              <View
                style={[
                  styles.quickActionIcon,
                  { backgroundColor: colors.infoLight },
                ]}
              >
                <Share2 size={18} color={colors.info} />
              </View>
              <Text style={styles.quickActionLabel} numberOfLines={1}>
                ແບ່ງປັນລິ້ງ
              </Text>
            </TouchableOpacity>
          )}

          {document.canEdit && (
            <TouchableOpacity
              style={styles.quickActionCard}
              onPress={openEditSheet}
              activeOpacity={0.78}
            >
              <View
                style={[
                  styles.quickActionIcon,
                  { backgroundColor: colors.primaryLight },
                ]}
              >
                <Edit3 size={18} color={colors.primary} />
              </View>
              <Text style={styles.quickActionLabel} numberOfLines={1}>
                ແກ້ໄຂ
              </Text>
            </TouchableOpacity>
          )}

          {document.canDelete && (
            <TouchableOpacity
              style={styles.quickActionCard}
              onPress={handleDeleteDocument}
              disabled={deletingDoc}
              activeOpacity={0.78}
            >
              <View
                style={[
                  styles.quickActionIcon,
                  { backgroundColor: colors.dangerLight },
                ]}
              >
                {deletingDoc ? (
                  <ActivityIndicator size="small" color={colors.danger} />
                ) : (
                  <Trash2 size={18} color={colors.danger} />
                )}
              </View>
              <Text
                style={[styles.quickActionLabel, { color: colors.danger }]}
                numberOfLines={1}
              >
                ລຶບອອກ
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Versions History Card */}
        {document.versions && document.versions.length > 0 && (
          <View style={styles.card}>
            <SectionHeader
              title={`ປະຫວັດສະບັບ (${document.versions.length})`}
            />
            {document.versions.map((ver, idx) => {
              const isLast = idx === document.versions.length - 1;
              return (
                <View
                  key={ver.id}
                  style={[styles.versionRow, isLast && styles.lastListItem]}
                >
                  <View style={styles.versionTag}>
                    <Text style={styles.versionTagText}>
                      v{ver.versionNumber}
                    </Text>
                  </View>
                  <View style={styles.versionInfo}>
                    <Text style={styles.listItemTitle} numberOfLines={1}>
                      {ver.fileName}
                    </Text>
                    <Text style={styles.mutedText}>
                      {ver.fileSize}
                      {ver.note ? ` • ${ver.note}` : ''}
                    </Text>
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
              );
            })}
          </View>
        )}

        {/* Comments Thread Card */}
        <View style={styles.card}>
          <SectionHeader
            title={`ຄຳເຫັນ (${document.comments?.length || 0})`}
          />

          {document.comments && document.comments.length > 0 ? (
            document.comments.map((c, idx) => {
              const canDeleteComment =
                c.user?.id === user?.id || user?.role === 'admin';
              const commenterName =
                c.user?.fullName || c.user?.username || 'ຜູ້ໃຊ້';
              const initial = commenterName.slice(0, 1).toUpperCase();
              const isLast = idx === document.comments.length - 1;
              return (
                <View
                  key={c.id}
                  style={[styles.commentRow, isLast && styles.lastListItem]}
                >
                  <View style={styles.commentAvatar}>
                    <Text style={styles.commentAvatarText}>{initial}</Text>
                  </View>
                  <View style={styles.commentContent}>
                    <Text style={styles.listItemTitle}>{commenterName}</Text>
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
                        <Trash2 size={15} color={colors.danger} />
                      )}
                    </TouchableOpacity>
                  )}
                </View>
              );
            })
          ) : (
            <Text style={styles.emptyCommentsText}>
              ຍັງບໍ່ມີຄຳເຫັນ — ພິມຂໍ້ຄວາມເພື່ອສົນທະນາກ່ຽວກັບເອກະສານນີ້
            </Text>
          )}

          {/* Inline Pill Comment Composer */}
          <View style={styles.commentComposer}>
            <TextInput
              style={styles.commentField}
              placeholder="ຂຽນຄຳເຫັນ..."
              placeholderTextColor={colors.textMuted}
              value={commentText}
              onChangeText={setCommentText}
              multiline
            />
            <TouchableOpacity
              style={[
                styles.commentSendBtn,
                (!commentText.trim() || submittingComment) &&
                  styles.commentSendBtnDisabled,
              ]}
              onPress={handleAddComment}
              disabled={!commentText.trim() || submittingComment}
              accessibilityLabel="ສົ່ງຄຳເຫັນ"
              activeOpacity={0.8}
            >
              {submittingComment ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <Send size={16} color={colors.onPrimary} />
              )}
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      {/* Bottom Sheet Modals (Request Signature / Edit Metadata / Share Link) */}
      <Modal
        visible={activeSheet !== null}
        animationType="slide"
        transparent
        onRequestClose={() => setActiveSheet(null)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {activeSheet === 'sign'
                  ? 'ສົ່ງຄຳຂໍເຊັນເອກະສານ'
                  : activeSheet === 'edit'
                    ? 'ແກ້ໄຂຂໍ້ມູນເອກະສານ'
                    : 'ສ້າງລິ້ງແບ່ງປັນເອກະສານ'}
              </Text>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setActiveSheet(null)}
                accessibilityLabel="ປິດ"
              >
                <X size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {activeSheet === 'sign' && (
                <View>
                  <Text style={styles.fieldLabel}>ເລືອກຜູ້ເຊັນອະນຸມັດ</Text>
                  {loadingSigners ? (
                    <ActivityIndicator
                      size="small"
                      color={colors.primary}
                      style={styles.sheetLoader}
                    />
                  ) : signers.length === 0 ? (
                    <Text style={styles.mutedText}>ບໍ່ພົບລາຍຊື່ຜູ້ເຊັນ</Text>
                  ) : (
                    <View style={styles.signerList}>
                      {signers.map((signer) => {
                        const isSelected = selectedSignerId === signer.id;
                        return (
                          <TouchableOpacity
                            key={signer.id}
                            style={[
                              styles.signerItem,
                              isSelected && styles.signerItemActive,
                            ]}
                            onPress={() => setSelectedSignerId(signer.id)}
                          >
                            <Text
                              style={[
                                styles.signerName,
                                isSelected && styles.signerNameActive,
                              ]}
                            >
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
                    label="ຂໍ້ຄວາມເຖິງຜູ້ເຊັນ"
                    placeholder="ລະບຸລາຍລະອຽດ ຖ້າມີ..."
                    value={requestMessage}
                    onChangeText={setRequestMessage}
                    multiline
                  />
                  <Button
                    title="ຢືນຢັນສົ່ງຄຳຂໍເຊັນ"
                    onPress={handleSendSignatureRequest}
                    loading={sendingRequest}
                  />
                </View>
              )}

              {activeSheet === 'edit' && (
                <View>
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
                          style={[
                            styles.chip,
                            isSelected && styles.chipActive,
                          ]}
                          onPress={() => setEditStatus(opt.value)}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              isSelected && styles.chipTextActive,
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <Text style={styles.fieldLabel}>ລະດັບການເຂົ້າເຖິງ</Text>
                  <View style={styles.chipsRow}>
                    {CONFIDENTIALITY_OPTIONS.map((opt) => {
                      const isSelected = editConfidentiality === opt.value;
                      return (
                        <TouchableOpacity
                          key={opt.value}
                          style={[
                            styles.chip,
                            isSelected && styles.chipActive,
                          ]}
                          onPress={() => setEditConfidentiality(opt.value)}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              isSelected && styles.chipTextActive,
                            ]}
                          >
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
                      onPress={() => setActiveSheet(null)}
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

              {activeSheet === 'share' && (
                <View>
                  <View style={styles.switchRow}>
                    <Text style={styles.switchLabel}>
                      ອະນຸຍາດໃຫ້ດາວໂຫຼດໄຟລ໌
                    </Text>
                    <Switch
                      value={allowDownload}
                      onValueChange={setAllowDownload}
                      trackColor={{
                        false: colors.border,
                        true: colors.primaryLight,
                      }}
                      thumbColor={
                        allowDownload ? colors.primary : colors.textMuted
                      }
                    />
                  </View>

                  <Input
                    label="ຈຳນວນວັນໝົດອາຍຸ (1–365 ຫຼື ປະວ່າງ)"
                    placeholder="ເຊັ່ນ: 7"
                    value={expiresInDaysInput}
                    onChangeText={(text) =>
                      setExpiresInDaysInput(text.replace(/[^0-9]/g, ''))
                    }
                    keyboardType="number-pad"
                  />

                  <Button
                    title="ສ້າງລິ້ງແບ່ງປັນ"
                    onPress={handleCreateShareLink}
                    loading={creatingShare}
                  />

                  {shareResult && (
                    <View style={styles.shareResultBox}>
                      <Text style={styles.shareResultTitle}>
                        ລິ້ງແບ່ງປັນທີ່ສ້າງສຳເລັດ:
                      </Text>
                      <Text style={styles.shareResultUrl} selectable>
                        {shareResult.sharePath}
                      </Text>
                      <Text style={styles.mutedText}>
                        ສິດດາວໂຫຼດ:{' '}
                        {shareResult.allowDownload
                          ? 'ອະນຸຍາດ'
                          : 'ເບິ່ງເທົ່ານັ້ນ'}
                        {shareResult.expiresAt
                          ? ` • ໝົດອາຍຸ: ${new Date(
                              shareResult.expiresAt
                            ).toLocaleDateString('lo-LA')}`
                          : ' • ບໍ່ມີກຳນົດໝົດອາຍຸ'}
                      </Text>
                    </View>
                  )}
                </View>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  extBadgeBox: {
    width: 48,
    height: 48,
    borderRadius: radii.md,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  extBadgeText: {
    fontFamily: fontFamilies.latinBold,
    fontSize: 9,
    lineHeight: 12,
    color: colors.primary,
    marginTop: 1,
  },
  heroTitleWrap: {
    flex: 1,
    gap: spacing.xs,
  },
  title: {
    ...textStyles.h3,
    fontSize: 17,
    lineHeight: 24,
    color: colors.textPrimary,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  pillBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  pillBadgeText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 11,
    lineHeight: 16,
  },
  favButton: {
    padding: 4,
  },
  descriptionBox: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.background,
  },
  description: {
    ...textStyles.body,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSecondary,
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  metaTile: {
    width: '48.5%',
    backgroundColor: colors.background,
    borderRadius: radii.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  metaLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 3,
  },
  metaLabel: {
    ...textStyles.caption,
    fontSize: 11,
    color: colors.textSubtle,
  },
  metaValue: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 13,
    lineHeight: 19,
    color: colors.textPrimary,
  },
  fileBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.brandSoft,
    gap: spacing.sm,
  },
  fileBarLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  fileBarIcon: {
    width: 36,
    height: 36,
    borderRadius: radii.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileBarTextWrap: {
    flex: 1,
  },
  fileBarAction: {
    fontFamily: fontFamilies.laoBold,
    fontSize: 13,
    lineHeight: 19,
    color: colors.primary,
  },
  fileBarName: {
    ...textStyles.caption,
    fontSize: 11,
    color: colors.textSubtle,
  },
  quickActionsBar: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  quickActionCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    alignItems: 'center',
    gap: 6,
    ...shadows.sm,
  },
  quickActionIcon: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickActionLabel: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 12,
    lineHeight: 17,
    color: colors.textPrimary,
  },
  versionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  lastListItem: {
    borderBottomWidth: 0,
  },
  versionTag: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.sm,
    backgroundColor: colors.primaryLight,
  },
  versionTagText: {
    fontFamily: fontFamilies.latinBold,
    fontSize: 11,
    color: colors.primary,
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
  commentAvatar: {
    width: 32,
    height: 32,
    borderRadius: radii.pill,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  commentAvatarText: {
    fontFamily: fontFamilies.latinBold,
    fontSize: 13,
    color: colors.primary,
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
    lineHeight: 19,
    color: colors.textPrimary,
  },
  commentBody: {
    ...textStyles.body,
    fontSize: 13,
    lineHeight: 19,
    color: colors.textSecondary,
    marginTop: 2,
  },
  emptyCommentsText: {
    ...textStyles.caption,
    fontSize: 13,
    color: colors.textSubtle,
    marginBottom: spacing.md,
  },
  commentComposer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.md,
    backgroundColor: colors.background,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  commentField: {
    flex: 1,
    fontFamily: fontFamilies.laoRegular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textPrimary,
    minHeight: 38,
    maxHeight: 100,
    paddingVertical: 8,
  },
  commentSendBtn: {
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  commentSendBtnDisabled: {
    backgroundColor: colors.border,
  },
  mutedText: {
    ...textStyles.caption,
    fontSize: 12,
    color: colors.textSubtle,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.backdrop,
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    padding: spacing.lg,
    maxHeight: '85%',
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
    fontSize: 17,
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
  sheetLoader: {
    marginVertical: spacing.md,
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
    paddingVertical: 7,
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
    padding: 12,
    borderRadius: radii.md,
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
    lineHeight: 20,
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
});

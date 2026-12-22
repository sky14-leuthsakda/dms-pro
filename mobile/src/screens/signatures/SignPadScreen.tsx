import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import axios from 'axios';
import * as DocumentPicker from 'expo-document-picker';
import { Check, Upload } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { Input } from '../../components/common/Input';
import { Button } from '../../components/common/Button';
import { ProtectedImage } from '../../components/common/ProtectedImage';
import { signaturesApi, type SignDocumentPayload } from '../../services/api/signatures.api';
import { extractApiErrorMessage } from '../../services/api/client';
import { showAlert } from '../../services/alertHelper';
import type {
  OrganizationStamp,
  PersonalSignature,
  SavedSignature,
} from '../../types/document';
import type { SignatureStackParamList } from '../../navigation/types';
import { colors, fontFamilies, radii, spacing, textStyles } from '../../theme';

type SignPadRouteProp = RouteProp<SignatureStackParamList, 'SignPad'>;

const MAX_SIGNATURE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB limit per V1_CONTRACT.md
const ALLOWED_IMAGE_MIME = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
const ALLOWED_IMAGE_EXT = /\.(png|jpe?g|webp)$/i;

const isValidImageAsset = (asset: DocumentPicker.DocumentPickerAsset): boolean => {
  const mime = asset.mimeType?.toLowerCase();
  if (mime) {
    if (ALLOWED_IMAGE_MIME.includes(mime)) {
      return true;
    }
    if (mime !== 'application/octet-stream') {
      return false;
    }
  }
  return Boolean(asset.name && ALLOWED_IMAGE_EXT.test(asset.name));
};

const blobToDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode image'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(blob);
  });

export const SignPadScreen = () => {
  const navigation = useNavigation();
  const route = useRoute<SignPadRouteProp>();
  const { user } = useAuth();
  const { requestId, documentTitle, requesterName, message } = route.params;

  const isPrivilegedRole = user?.role === 'ceo' || user?.role === 'admin';

  const [loadingOptions, setLoadingOptions] = useState(true);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [personalSignatures, setPersonalSignatures] = useState<PersonalSignature[]>([]);
  const [savedSignature, setSavedSignature] = useState<SavedSignature | null>(null);
  const [stamps, setStamps] = useState<OrganizationStamp[]>([]);

  const [selectedMode, setSelectedMode] = useState<'personal' | 'saved' | 'upload'>('personal');
  const [selectedPersonalId, setSelectedPersonalId] = useState<number | null>(null);
  const [uploadedDataUrl, setUploadedDataUrl] = useState<string>('');
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [selectedStampId, setSelectedStampId] = useState<number | null>(null);
  const [signerTitle, setSignerTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const loadOptions = async () => {
      setOptionsError(null);
      const loadErrors: string[] = [];

      const [personalSettled, savedSettled, stampsSettled] = await Promise.allSettled([
        signaturesApi.getPersonalSignatures(),
        signaturesApi.getSavedSignature(),
        isPrivilegedRole ? signaturesApi.getStamps() : Promise.resolve(null),
      ]);

      let pList: PersonalSignature[] = [];
      if (personalSettled.status === 'fulfilled') {
        pList = personalSettled.value.results || [];
        setPersonalSignatures(pList);
      } else {
        setPersonalSignatures([]);
        loadErrors.push(
          extractApiErrorMessage(
            personalSettled.reason,
            'ບໍ່ສາມາດໂຫຼດລາຍເຊັນສ່ວນຕົວໄດ້'
          )
        );
      }

      let savedSig: SavedSignature | null = null;
      if (savedSettled.status === 'fulfilled') {
        savedSig = savedSettled.value;
        setSavedSignature(savedSig);
      } else {
        setSavedSignature(null);
        const isNotFound =
          axios.isAxiosError(savedSettled.reason) &&
          savedSettled.reason.response?.status === 404;
        if (!isNotFound) {
          loadErrors.push(
            extractApiErrorMessage(
              savedSettled.reason,
              'ບໍ່ສາມາດໂຫຼດລາຍເຊັນທີ່ບັນທຶກໄວ້ໄດ້'
            )
          );
        }
      }

      if (isPrivilegedRole) {
        if (stampsSettled.status === 'fulfilled' && stampsSettled.value) {
          setStamps(stampsSettled.value.results || []);
        } else if (stampsSettled.status === 'rejected') {
          setStamps([]);
          const isForbidden =
            axios.isAxiosError(stampsSettled.reason) &&
            stampsSettled.reason.response?.status === 403;
          if (!isForbidden) {
            loadErrors.push(
              extractApiErrorMessage(
                stampsSettled.reason,
                'ບໍ່ສາມາດໂຫຼດລາຍການຕາຈຳອົງກອນໄດ້'
              )
            );
          }
        }
      } else {
        setStamps([]);
      }

      if (loadErrors.length > 0) {
        setOptionsError(loadErrors.join('\n'));
      }

      const defaultSig = pList.find((s) => s.isDefault) || pList[0];
      if (defaultSig) {
        setSelectedMode('personal');
        setSelectedPersonalId(defaultSig.id);
        if (defaultSig.title) setSignerTitle(defaultSig.title);
      } else if (savedSig) {
        setSelectedMode('saved');
        if (savedSig.title) setSignerTitle(savedSig.title);
      } else {
        setSelectedMode('upload');
      }

      setLoadingOptions(false);
    };

    loadOptions();
  }, [isPrivilegedRole]);

  const handlePickSignatureImage = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['image/png', 'image/jpeg', 'image/webp'],
      });
      if (res.canceled || !res.assets || res.assets.length === 0) {
        return;
      }
      const asset = res.assets[0];
      if (!isValidImageAsset(asset)) {
        showAlert('ໄຟລ໌ບໍ່ຖືກຕ້ອງ', 'ຮອງຮັບສະເພາະໄຟລ໌ຮູບພາບ PNG, JPEG ຫຼື WEBP ເທົ່ານັ້ນ');
        return;
      }
      if (asset.size && asset.size > MAX_SIGNATURE_SIZE_BYTES) {
        showAlert('ໄຟລ໌ໃຫຍ່ເກີນໄປ', 'ຂະໜາດຮູບພາບລາຍເຊັນຕ້ອງບໍ່ເກີນ 5 MB');
        return;
      }

      const blob = asset.file ? asset.file : await (await fetch(asset.uri)).blob();
      if (blob.size > MAX_SIGNATURE_SIZE_BYTES) {
        showAlert('ໄຟລ໌ໃຫຍ່ເກີນໄປ', 'ຂະໜາດຮູບພາບລາຍເຊັນຕ້ອງບໍ່ເກີນ 5 MB');
        return;
      }

      const dataUrl = await blobToDataUrl(blob);
      setUploadedDataUrl(dataUrl);
      setUploadedFileName(asset.name);
      setSelectedMode('upload');
    } catch {
      showAlert('ຜິດພາດ', 'ບໍ່ສາມາດອ່ານຮູບພາບລາຍເຊັນໄດ້');
    }
  };

  const handleConfirmSign = async () => {
    const payload: SignDocumentPayload = {
      signerTitle: signerTitle.trim(),
      notes: notes.trim(),
      stampId: selectedStampId ?? undefined,
    };

    if (selectedMode === 'personal') {
      if (!selectedPersonalId) {
        showAlert('ແຈ້ງເຕືອນ', 'ກະລຸນາເລືອກລາຍເຊັນສ່ວນຕົວ');
        return;
      }
      payload.personalSignatureId = selectedPersonalId;
      payload.signatureType = 'personal';
    } else if (selectedMode === 'saved') {
      payload.useSaved = true;
      payload.signatureType = 'saved';
    } else {
      if (!uploadedDataUrl) {
        showAlert('ແຈ້ງເຕືອນ', 'ກະລຸນາເລືອກຮູບພາບລາຍເຊັນ (PNG/JPEG/WEBP)');
        return;
      }
      payload.signature = uploadedDataUrl;
      payload.signatureType = 'upload';
    }

    setSaving(true);
    try {
      const res = await signaturesApi.signDocument(requestId, payload);
      showAlert(
        'ເຊັນສຳເລັດ',
        `ເອກະສານຖືກເຊັນແລ້ວ (ລະຫັດໃບຢັ້ງຢືນ: ${res.signature.certificateId})`,
        () => navigation.goBack()
      );
    } catch (error: unknown) {
      showAlert('ເຊັນບໍ່ສຳເລັດ', extractApiErrorMessage(error, 'ບໍ່ສາມາດບັນທຶກການເຊັນໄດ້'));
    } finally {
      setSaving(false);
    }
  };

  if (loadingOptions) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.infoCard}>
        <Text style={styles.docTitle}>{documentTitle}</Text>
        {Boolean(requesterName) && (
          <Text style={styles.meta}>ຜູ້ສົ່ງຄຳຂໍ: {requesterName}</Text>
        )}
        {Boolean(message) && <Text style={styles.meta}>ໝາຍເຫດ: {message}</Text>}
      </View>

      <Text style={styles.sectionTitle}>ເລືອກລາຍເຊັນ</Text>

      {Boolean(optionsError) && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorBannerText}>{optionsError}</Text>
        </View>
      )}

      {personalSignatures.map((sig) => {
        const isSelected = selectedMode === 'personal' && selectedPersonalId === sig.id;
        return (
          <TouchableOpacity
            key={sig.id}
            style={[styles.optionCard, isSelected && styles.optionCardActive]}
            onPress={() => {
              setSelectedMode('personal');
              setSelectedPersonalId(sig.id);
              if (sig.title) setSignerTitle(sig.title);
            }}
          >
            {Boolean(sig.imageUrl) && (
              <ProtectedImage
                uri={sig.imageUrl}
                style={styles.previewImage}
                containerStyle={styles.previewThumb}
                resizeMode="contain"
              />
            )}
            <View style={styles.optionTextWrap}>
              <Text style={styles.optionTitle}>{sig.name}</Text>
              {Boolean(sig.title) && <Text style={styles.optionSub}>{sig.title}</Text>}
            </View>
            {isSelected && <Check size={18} color={colors.primary} />}
          </TouchableOpacity>
        );
      })}

      {savedSignature && (
        <TouchableOpacity
          style={[styles.optionCard, selectedMode === 'saved' && styles.optionCardActive]}
          onPress={() => {
            setSelectedMode('saved');
            if (savedSignature.title) setSignerTitle(savedSignature.title);
          }}
        >
          <View style={styles.optionTextWrap}>
            <Text style={styles.optionTitle}>ໃຊ້ລາຍເຊັນທີ່ບັນທຶກໄວ້ໃນໂປຣໄຟລ໌</Text>
            {Boolean(savedSignature.title) && (
              <Text style={styles.optionSub}>{savedSignature.title}</Text>
            )}
          </View>
          {selectedMode === 'saved' && <Check size={18} color={colors.primary} />}
        </TouchableOpacity>
      )}

      <TouchableOpacity
        style={[styles.uploadOption, selectedMode === 'upload' && styles.optionCardActive]}
        onPress={handlePickSignatureImage}
      >
        <Upload size={18} color={colors.primary} />
        <Text style={styles.uploadOptionText}>
          {uploadedFileName
            ? `ເລືອກແລ້ວ: ${uploadedFileName}`
            : 'ອັບໂຫຼດຮູບລາຍເຊັນ (PNG/JPEG/WEBP ≤ 5MB)'}
        </Text>
      </TouchableOpacity>

      {isPrivilegedRole && stamps.length > 0 && (
        <View style={styles.stampSection}>
          <Text style={styles.sectionTitle}>ຕາຈຳ (ທາງເລືອກສຳລັບ CEO / Admin)</Text>
          {stamps.map((stamp) => {
            const isSelected = selectedStampId === stamp.id;
            return (
              <TouchableOpacity
                key={stamp.id}
                style={[styles.optionCard, isSelected && styles.optionCardActive]}
                onPress={() => setSelectedStampId(isSelected ? null : stamp.id)}
              >
                {Boolean(stamp.imageUrl) && (
                  <ProtectedImage
                    uri={stamp.imageUrl}
                    style={styles.previewImage}
                    containerStyle={styles.previewThumb}
                    resizeMode="contain"
                  />
                )}
                <View style={styles.optionTextWrap}>
                  <Text style={styles.optionTitle}>{stamp.name}</Text>
                  <Text style={styles.optionSub}>
                    {stamp.stampTypeDisplay || stamp.stampType}
                    {stamp.departmentName ? ` • ${stamp.departmentName}` : ''}
                  </Text>
                </View>
                {isSelected && <Check size={18} color={colors.primary} />}
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      <Input
        label="ຕຳແໜ່ງຜູ້ເຊັນ"
        placeholder="ເຊັ່ນ: ຫົວໜ້າພະແນກ..."
        value={signerTitle}
        onChangeText={setSignerTitle}
      />

      <Input
        label="ໝາຍເຫດ (ຖ້າມີ)"
        placeholder="ຂໍ້ຄວາມປະກອບການເຊັນ..."
        value={notes}
        onChangeText={setNotes}
      />

      <Button
        title="ຢືນຢັນການເຊັນເອກະສານ"
        onPress={handleConfirmSign}
        loading={saving}
        style={styles.submitBtn}
      />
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
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  infoCard: {
    backgroundColor: colors.surface,
    padding: 14,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.base,
  },
  docTitle: {
    ...textStyles.bodySemiBold,
    fontSize: 16,
    color: colors.textPrimary,
  },
  meta: {
    ...textStyles.caption,
    fontSize: 13,
    color: colors.textSubtle,
    marginTop: spacing.xs,
  },
  sectionTitle: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 14,
    lineHeight: 22,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  errorBanner: {
    backgroundColor: colors.dangerLight,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radii.sm,
    padding: 10,
    marginBottom: 10,
  },
  errorBannerText: {
    ...textStyles.caption,
    fontSize: 13,
    color: colors.danger,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.sm,
    gap: 10,
  },
  optionCardActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  previewThumb: {
    width: 48,
    height: 36,
    borderRadius: radii.sm,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  previewImage: {
    width: 48,
    height: 36,
  },
  optionTextWrap: {
    flex: 1,
    marginRight: spacing.sm,
  },
  optionTitle: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 14,
    lineHeight: 22,
    color: colors.textPrimary,
  },
  optionSub: {
    ...textStyles.caption,
    color: colors.textSubtle,
    marginTop: 2,
  },
  uploadOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.primary,
    backgroundColor: colors.surface,
    marginBottom: spacing.base,
  },
  uploadOptionText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 14,
    lineHeight: 22,
    color: colors.primary,
  },
  stampSection: {
    marginBottom: spacing.md,
  },
  submitBtn: {
    marginTop: spacing.xs,
    marginBottom: spacing.xl,
  },
});

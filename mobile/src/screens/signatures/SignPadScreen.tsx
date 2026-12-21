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
import * as DocumentPicker from 'expo-document-picker';
import { Check, Upload } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { Input } from '../../components/common/Input';
import { Button } from '../../components/common/Button';
import { signaturesApi, type SignDocumentPayload } from '../../services/api/signatures.api';
import { extractApiErrorMessage } from '../../services/api/client';
import { showAlert } from '../../services/alertHelper';
import type {
  OrganizationStamp,
  PersonalSignature,
  SavedSignature,
} from '../../types/document';
import type { SignatureStackParamList } from '../../navigation/AppNavigator';
import { colors } from '../../theme/colors';

type SignPadRouteProp = RouteProp<SignatureStackParamList, 'SignPad'>;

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
      try {
        setOptionsError(null);
        const [personalRes, savedRes, stampsRes] = await Promise.all([
          signaturesApi.getPersonalSignatures(),
          signaturesApi.getSavedSignature().catch(() => null),
          isPrivilegedRole
            ? signaturesApi.getStamps().catch(() => ({ results: [] as OrganizationStamp[] }))
            : Promise.resolve({ results: [] as OrganizationStamp[] }),
        ]);

        const pList = personalRes.results || [];
        setPersonalSignatures(pList);
        setSavedSignature(savedRes);
        setStamps(stampsRes.results || []);

        const defaultSig = pList.find((s) => s.isDefault) || pList[0];
        if (defaultSig) {
          setSelectedMode('personal');
          setSelectedPersonalId(defaultSig.id);
          if (defaultSig.title) setSignerTitle(defaultSig.title);
        } else if (savedRes) {
          setSelectedMode('saved');
          if (savedRes.title) setSignerTitle(savedRes.title);
        } else {
          setSelectedMode('upload');
        }
      } catch (error: unknown) {
        setOptionsError(extractApiErrorMessage(error, 'ບໍ່ສາມາດໂຫຼດລາຍເຊັນທີ່ບັນທຶກໄວ້ໄດ້'));
        setSelectedMode('upload');
      } finally {
        setLoadingOptions(false);
      }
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
      const blob = asset.file ? asset.file : await (await fetch(asset.uri)).blob();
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
        `ເອກະສານຖືກເຊັນແລ້ວ (Certificate: ${res.signature.certificateId})`,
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
    <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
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
          {uploadedFileName ? `ເລືອກແລ້ວ: ${uploadedFileName}` : 'ອັບໂຫຼດຮູບລາຍເຊັນ (PNG/JPEG)'}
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
    padding: 16,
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
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 16,
  },
  docTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
    lineHeight: 23,
  },
  meta: {
    fontSize: 13,
    color: colors.textMuted,
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 8,
  },
  errorBanner: {
    backgroundColor: colors.dangerLight,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: 8,
    padding: 10,
    marginBottom: 10,
  },
  errorBannerText: {
    fontSize: 13,
    color: colors.danger,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 8,
  },
  optionCardActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  optionTextWrap: {
    flex: 1,
    marginRight: 8,
  },
  optionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  optionSub: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 2,
  },
  uploadOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.primary,
    backgroundColor: colors.surface,
    marginBottom: 16,
  },
  uploadOptionText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.primary,
  },
  stampSection: {
    marginBottom: 12,
  },
  submitBtn: {
    marginTop: 4,
    marginBottom: 24,
  },
});

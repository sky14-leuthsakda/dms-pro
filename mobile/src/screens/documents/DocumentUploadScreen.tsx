import React, { useState } from 'react';
import { View, Text, StyleSheet, Alert, TouchableOpacity } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { UploadCloud } from 'lucide-react-native';
import { Input } from '../../components/common/Input';
import { Button } from '../../components/common/Button';
import { colors } from '../../theme/colors';

export const DocumentUploadScreen = () => {
  const [title, setTitle] = useState('');
  const [file, setFile] = useState<any>(null);
  const [uploading, setUploading] = useState(false);

  const pickFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
      });
      if (!res.canceled && res.assets && res.assets.length > 0) {
        setFile(res.assets[0]);
      }
    } catch {
      Alert.alert('ຜິດພາດ', 'ບໍ່ສາມາດເລືອກໄຟລ໌ໄດ້');
    }
  };

  const handleUpload = () => {
    if (!title.trim() || !file) {
      Alert.alert('ແຈ້ງເຕືອນ', 'ກະລຸນາປ້ອນຫົວຂໍ້ ແລະ ເລືອກໄຟລ໌ເອກະສານ');
      return;
    }
    setUploading(true);
    setTimeout(() => {
      setUploading(false);
      Alert.alert('ສຳເລັດ', 'ອັບໂຫຼດເອກະສານຮຽບຮ້ອຍແລ້ວ');
    }, 1000);
  };

  return (
    <View style={styles.container}>
      <Input
        label="ຫົວຂໍ້ເອກະສານ"
        placeholder="ປ້ອນຫົວຂໍ້ເອກະສານ..."
        value={title}
        onChangeText={setTitle}
      />

      <TouchableOpacity style={styles.uploadBox} onPress={pickFile} activeOpacity={0.7}>
        <UploadCloud size={36} color={colors.primary} />
        <Text style={styles.uploadText}>
          {file ? file.name : 'ກົດເພື່ອເລືອກໄຟລ໌ (PDF, DOCX)'}
        </Text>
      </TouchableOpacity>

      <Button
        title="ອັບໂຫຼດເອກະສານ"
        onPress={handleUpload}
        loading={uploading}
        style={styles.btn}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    backgroundColor: colors.background,
  },
  uploadBox: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderStyle: 'dashed',
    borderRadius: 12,
    padding: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    marginVertical: 16,
  },
  uploadText: {
    fontSize: 14,
    color: colors.textMuted,
    marginTop: 8,
    textAlign: 'center',
  },
  btn: {
    marginTop: 8,
  },
});

import React, { useRef, useState } from 'react';
import { View, Text, StyleSheet, Alert } from 'react-native';
import { Button } from '../../components/common/Button';
import { colors } from '../../theme/colors';

export const SignPadScreen = () => {
  const [saving, setSaving] = useState(false);

  const handleSaveSignature = () => {
    setSaving(true);
    setTimeout(() => {
      setSaving(false);
      Alert.alert('ສຳເລັດ', 'ບັນທຶກລາຍເຊັນຮຽບຮ້ອຍແລ້ວ');
    }, 1000);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.hint}>ກະລຸນາເຊັນລາຍເຊັນຂອງທ່ານໃນກອບລຸ່ມນີ້</Text>
      
      <View style={styles.canvasContainer}>
        {/* Placeholder ສຳລັບ Signature Canvas */}
        <Text style={styles.canvasPlaceholder}>[ ກະດານເຊັນລາຍເຊັນດິຈິຕອນ ]</Text>
      </View>

      <View style={styles.btnRow}>
        <Button
          title="ລຶບແຕ້ມໃໝ່"
          variant="outline"
          onPress={() => {}}
          style={styles.halfBtn}
        />
        <Button
          title="ຢືນຢັນການເຊັນ"
          onPress={handleSaveSignature}
          loading={saving}
          style={styles.halfBtn}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    backgroundColor: colors.background,
  },
  hint: {
    fontSize: 14,
    color: colors.textMuted,
    marginBottom: 12,
    textAlign: 'center',
  },
  canvasContainer: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  canvasPlaceholder: {
    color: colors.textMuted,
    fontSize: 16,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
  },
  halfBtn: {
    flex: 1,
  },
});

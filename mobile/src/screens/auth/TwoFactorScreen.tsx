import React, { useState } from 'react';
import { View, Text, StyleSheet, Alert } from 'react-native';
import { Input } from '../../components/common/Input';
import { Button } from '../../components/common/Button';
import { colors } from '../../theme/colors';

export const TwoFactorScreen = () => {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);

  const handleVerify = async () => {
    if (code.length !== 6) {
      Alert.alert('ແຈ້ງເຕືອນ', 'ລະຫັດ 2FA ຕ້ອງມີ 6 ຕົວເລກ');
      return;
    }
    setLoading(true);
    // TODO: ເຊື່ອມຕໍ່ API verify2fa
    setLoading(false);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>ຢືນຢັນຕົວຕົນ 2FA</Text>
      <Text style={styles.desc}>
        ກະລຸນາປ້ອນລະຫັດ 6 ຕົວເລກຈາກແອັບ Authenticator ຂອງທ່ານ
      </Text>

      <Input
        placeholder="000000"
        value={code}
        onChangeText={setCode}
        keyboardType="number-pad"
        maxLength={6}
        style={styles.input}
      />

      <Button title="ຢືນຢັນ" onPress={handleVerify} loading={loading} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
  },
  desc: {
    fontSize: 14,
    color: colors.textMuted,
    textAlign: 'center',
    marginVertical: 12,
  },
  input: {
    textAlign: 'center',
    fontSize: 24,
    letterSpacing: 8,
  },
});

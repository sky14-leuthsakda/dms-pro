import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../../context/AuthContext';
import { Input } from '../../components/common/Input';
import { Button } from '../../components/common/Button';
import { extractApiErrorMessage } from '../../services/api/client';
import type { AuthStackParamList } from '../../navigation/AuthNavigator';
import { colors } from '../../theme/colors';

type TwoFactorRouteProp = RouteProp<AuthStackParamList, 'TwoFactor'>;
type TwoFactorNavProp = NativeStackNavigationProp<AuthStackParamList, 'TwoFactor'>;

export const TwoFactorScreen = () => {
  const navigation = useNavigation<TwoFactorNavProp>();
  const route = useRoute<TwoFactorRouteProp>();
  const { verify2fa } = useAuth();
  const tempToken = route.params?.tempToken || '';

  const [code, setCode] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleVerify = async () => {
    setErrorMessage(null);
    const cleanCode = code.trim();
    if (!tempToken) {
      setErrorMessage('ລະຫັດຢືນຢັນຊົ່ວຄາວໝົດອາຍຸແລ້ວ ກະລຸນາເຂົ້າສູ່ລະບົບໃໝ່');
      return;
    }
    if (cleanCode.length !== 6) {
      setErrorMessage('ລະຫັດ 2FA ຕ້ອງມີ 6 ຕົວເລກ');
      return;
    }

    setLoading(true);
    try {
      await verify2fa(tempToken, cleanCode);
    } catch (error: unknown) {
      setErrorMessage(extractApiErrorMessage(error, 'ລະຫັດ 2FA ບໍ່ຖືກຕ້ອງ ຫຼື ໝົດອາຍຸແລ້ວ'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>ຢືນຢັນຕົວຕົນ 2FA</Text>
      <Text style={styles.desc}>
        ກະລຸນາປ້ອນລະຫັດ 6 ຕົວເລກຈາກແອັບ Authenticator ຂອງທ່ານ
      </Text>

      {Boolean(errorMessage) && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{errorMessage}</Text>
        </View>
      )}

      <Input
        placeholder="000000"
        value={code}
        onChangeText={(text) => setCode(text.replace(/[^0-9]/g, ''))}
        keyboardType="number-pad"
        maxLength={6}
        style={styles.input}
      />

      <Button title="ຢືນຢັນ" onPress={handleVerify} loading={loading} />
      <Button
        title="ກັບຄືນໜ້າເຂົ້າສູ່ລະບົບ"
        variant="outline"
        onPress={() => navigation.goBack()}
        style={styles.backButton}
      />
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
    lineHeight: 22,
  },
  errorBanner: {
    backgroundColor: colors.dangerLight,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: 8,
    padding: 10,
    marginBottom: 14,
  },
  errorText: {
    fontSize: 13,
    color: colors.danger,
    textAlign: 'center',
    lineHeight: 20,
  },
  input: {
    textAlign: 'center',
    fontSize: 24,
    letterSpacing: 8,
  },
  backButton: {
    marginTop: 12,
  },
});

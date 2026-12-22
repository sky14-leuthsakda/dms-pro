import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../../context/AuthContext';
import { Input } from '../../components/common/Input';
import { Button } from '../../components/common/Button';
import { extractApiErrorMessage } from '../../services/api/client';
import type { AuthStackParamList } from '../../navigation/types';
import { colors, fontFamilies, radii, spacing, textStyles } from '../../theme';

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
    padding: spacing.xl,
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  title: {
    ...textStyles.h1,
    fontSize: 22,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  desc: {
    ...textStyles.body,
    fontSize: 14,
    color: colors.textSubtle,
    textAlign: 'center',
    marginVertical: spacing.md,
  },
  errorBanner: {
    backgroundColor: colors.dangerLight,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radii.sm,
    padding: spacing.md,
    marginBottom: 14,
  },
  errorText: {
    ...textStyles.caption,
    fontSize: 13,
    color: colors.danger,
    textAlign: 'center',
  },
  input: {
    fontFamily: fontFamilies.latinBold,
    textAlign: 'center',
    fontSize: 24,
    lineHeight: 32,
    letterSpacing: 8,
  },
  backButton: {
    marginTop: spacing.md,
  },
});

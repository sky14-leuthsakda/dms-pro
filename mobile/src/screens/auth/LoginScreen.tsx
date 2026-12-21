import React, { useState } from 'react';
import { View, Text, StyleSheet, Alert, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { Input } from '../../components/common/Input';
import { Button } from '../../components/common/Button';
import { BrandLogo } from '../../components/common/BrandLogo';
import { colors } from '../../theme/colors';

export const LoginScreen = () => {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!username.trim() || !password) {
      Alert.alert('ແຈ້ງເຕືອນ', 'ກະລຸນາປ້ອນຊື່ຜູ້ໃຊ້ ແລະ ລະຫັດຜ່ານ');
      return;
    }

    setLoading(true);
    try {
      await login(username.trim(), password);
    } catch (error: any) {
      const msg = error.response?.data?.detail || 'ຊື່ຜູ້ໃຊ້ ຫຼື ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ';
      Alert.alert('ເຂົ້າສູ່ລະບົບບໍ່ສຳເລັດ', msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.header}>
          <BrandLogo size={64} variant="filled" />
          <Text style={styles.appTitle}>DMS PRO</Text>
          <Text style={styles.subtitle}>ລະບົບບໍລິຫານຈັດການເອກະສານອິເລັກໂຕຣນິກ</Text>
        </View>

        <View style={styles.form}>
          <Input
            label="ຊື່ຜູ້ໃຊ້ງານ (Username)"
            placeholder="ປ້ອນຊື່ຜູ້ໃຊ້..."
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
          />

          <Input
            label="ລະຫັດຜ່ານ (Password)"
            placeholder="ປ້ອນລະຫັດຜ່ານ..."
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />

          <Button
            title="ເຂົ້າສູ່ລະບົບ"
            onPress={handleLogin}
            loading={loading}
            style={styles.submitButton}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
  },
  header: {
    alignItems: 'center',
    marginBottom: 36,
  },
  appTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: colors.primary,
    letterSpacing: 1,
    marginTop: 14,
  },
  subtitle: {
    fontSize: 14,
    color: colors.textMuted,
    marginTop: 6,
    textAlign: 'center',
  },
  form: {
    backgroundColor: colors.surface,
    padding: 20,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  submitButton: {
    marginTop: 8,
  },
});

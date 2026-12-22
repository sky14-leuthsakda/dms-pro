import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Eye, EyeOff, KeyRound, User } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { Input } from '../../components/common/Input';
import { Button } from '../../components/common/Button';
import { BrandLogo } from '../../components/common/BrandLogo';
import { extractApiErrorMessage } from '../../services/api/client';
import type { AuthStackParamList } from '../../navigation/types';
import { colors, fontFamilies, radii, spacing, textStyles } from '../../theme';

type LoginNavProp = NativeStackNavigationProp<AuthStackParamList, 'Login'>;

export const LoginScreen = () => {
  const navigation = useNavigation<LoginNavProp>();
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    setErrorMessage(null);
    if (!username.trim() || !password) {
      setErrorMessage('ກະລຸນາປ້ອນຊື່ຜູ້ໃຊ້ ຫຼື ອີເມວ ແລະ ລະຫັດຜ່ານ');
      return;
    }

    setLoading(true);
    try {
      const res = await login(username.trim(), password);
      if (res.require2fa && res.tempToken) {
        navigation.navigate('TwoFactor', { tempToken: res.tempToken });
      }
    } catch (error: unknown) {
      setErrorMessage(extractApiErrorMessage(error, 'ຊື່ຜູ້ໃຊ້ ຫຼື ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <BrandLogo size={64} variant="filled" />
          <Text style={styles.appTitle}>DMS PRO</Text>
          <Text style={styles.subtitle}>ລະບົບບໍລິຫານຈັດການເອກະສານອິເລັກໂຕຣນິກ</Text>
        </View>

        <View style={styles.form}>
          {Boolean(errorMessage) && (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          )}

          <Input
            label="ຊື່ຜູ້ໃຊ້ງານ ຫຼື ອີເມວ"
            placeholder="ປ້ອນຊື່ຜູ້ໃຊ້ ຫຼື ອີເມວ..."
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            leftIcon={<User size={18} color={colors.textMuted} />}
          />

          <Input
            label="ລະຫັດຜ່ານ"
            placeholder="ປ້ອນລະຫັດຜ່ານ..."
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            containerStyle={styles.passwordInput}
            leftIcon={<KeyRound size={18} color={colors.textMuted} />}
            rightAccessory={
              <TouchableOpacity
                onPress={() => setShowPassword((prev) => !prev)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityLabel={showPassword ? 'ເຊື່ອງລະຫັດຜ່ານ' : 'ສະແດງລະຫັດຜ່ານ'}
              >
                {showPassword ? (
                  <EyeOff size={18} color={colors.textMuted} />
                ) : (
                  <Eye size={18} color={colors.textMuted} />
                )}
              </TouchableOpacity>
            }
          />

          <TouchableOpacity
            style={styles.forgotLink}
            onPress={() => navigation.navigate('ForgotPassword')}
            activeOpacity={0.7}
          >
            <Text style={styles.forgotLinkText}>ລືມລະຫັດຜ່ານ?</Text>
          </TouchableOpacity>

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
    padding: spacing.xl,
  },
  header: {
    alignItems: 'center',
    marginBottom: spacing.xxl,
  },
  appTitle: {
    fontFamily: fontFamilies.latinBold,
    fontSize: 28,
    lineHeight: 36,
    color: colors.primary,
    letterSpacing: 1,
    marginTop: 14,
  },
  subtitle: {
    ...textStyles.body,
    fontSize: 14,
    color: colors.textSubtle,
    marginTop: 6,
    textAlign: 'center',
  },
  form: {
    backgroundColor: colors.surface,
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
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
  },
  passwordInput: {
    marginBottom: spacing.sm,
  },
  forgotLink: {
    alignSelf: 'flex-end',
    paddingVertical: spacing.xs,
    marginBottom: spacing.md,
  },
  forgotLinkText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 13,
    lineHeight: 20,
    color: colors.primary,
  },
  submitButton: {
    marginTop: spacing.xs,
  },
});

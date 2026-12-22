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
import { ArrowLeft, Eye, EyeOff, KeyRound, Mail, ShieldCheck } from 'lucide-react-native';
import { Input } from '../../components/common/Input';
import { Button } from '../../components/common/Button';
import { BrandLogo } from '../../components/common/BrandLogo';
import { authApi } from '../../services/api/auth.api';
import { extractApiErrorMessage } from '../../services/api/client';
import { showAlert } from '../../services/alertHelper';
import type { AuthStackParamList } from '../../navigation/types';
import { colors, fontFamilies, radii, spacing, textStyles } from '../../theme';

type ForgotPasswordNavProp = NativeStackNavigationProp<AuthStackParamList, 'ForgotPassword'>;
type ResetStep = 'request' | 'confirm';

export const ForgotPasswordScreen = () => {
  const navigation = useNavigation<ForgotPasswordNavProp>();
  const [step, setStep] = useState<ResetStep>('request');

  const [email, setEmail] = useState('');
  const [uid, setUid] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleRequestReset = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMessage('ກະລຸນາປ້ອນອີເມວໃຫ້ຖືກຕ້ອງ');
      return;
    }

    setLoading(true);
    try {
      const res = await authApi.requestPasswordReset({ email: trimmedEmail });
      setSuccessMessage(
        res.message || 'ຖ້າອີເມວນີ້ມີໃນລະບົບ ທ່ານຈະໄດ້ຮັບຂໍ້ມູນ UID ແລະ Token ທາງອີເມວ'
      );
    } catch (error: unknown) {
      setErrorMessage(extractApiErrorMessage(error, 'ບໍ່ສາມາດສົ່ງຄຳຂໍຣີເຊັດລະຫັດຜ່ານໄດ້'));
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmReset = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    const cleanUid = uid.trim();
    const cleanToken = token.trim();

    if (!cleanUid || !cleanToken) {
      setErrorMessage('ກະລຸນາປ້ອນລະຫັດ UID ແລະ Token ຈາກອີເມວ');
      return;
    }
    if (!newPassword) {
      setErrorMessage('ກະລຸນາປ້ອນລະຫັດຜ່ານໃໝ່');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage('ລະຫັດຜ່ານໃໝ່ ແລະ ການຢືນຢັນລະຫັດຜ່ານບໍ່ກົງກັນ');
      return;
    }

    setLoading(true);
    try {
      const res = await authApi.confirmPasswordReset({
        uid: cleanUid,
        token: cleanToken,
        newPassword,
        confirmPassword,
      });
      showAlert(
        'ສຳເລັດ',
        res.message || 'ຕັ້ງລະຫັດຜ່ານໃໝ່ຮຽບຮ້ອຍແລ້ວ ກະລຸນາເຂົ້າສູ່ລະບົບດ້ວຍລະຫັດຜ່ານໃໝ່',
        () => navigation.navigate('Login')
      );
    } catch (error: unknown) {
      setErrorMessage(extractApiErrorMessage(error, 'ບໍ່ສາມາດຕັ້ງລະຫັດຜ່ານໃໝ່ໄດ້ ກະລຸນາກວດສອບ Token'));
    } finally {
      setLoading(false);
    }
  };

  const switchStep = (nextStep: ResetStep) => {
    setStep(nextStep);
    setErrorMessage(null);
    setSuccessMessage(null);
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <TouchableOpacity
          style={styles.backLink}
          onPress={() => navigation.goBack()}
          activeOpacity={0.7}
        >
          <ArrowLeft size={18} color={colors.primary} />
          <Text style={styles.backLinkText}>ກັບຄືນໜ້າເຂົ້າສູ່ລະບົບ</Text>
        </TouchableOpacity>

        <View style={styles.header}>
          <BrandLogo size={56} variant="filled" />
          <Text style={styles.title}>ກູ້ຄືນລະຫັດຜ່ານ</Text>
          <Text style={styles.subtitle}>
            ຂໍລະຫັດຢືນຢັນທາງອີເມວ ຫຼື ປ້ອນ UID ແລະ Token ເພື່ອຕັ້ງລະຫັດຜ່ານໃໝ່
          </Text>
        </View>

        <View style={styles.tabsRow}>
          <TouchableOpacity
            style={[styles.tabBtn, step === 'request' && styles.tabBtnActive]}
            onPress={() => switchStep('request')}
            activeOpacity={0.8}
          >
            <Text style={[styles.tabText, step === 'request' && styles.tabTextActive]}>
              1. ຂໍອີເມວຣີເຊັດ
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, step === 'confirm' && styles.tabBtnActive]}
            onPress={() => switchStep('confirm')}
            activeOpacity={0.8}
          >
            <Text style={[styles.tabText, step === 'confirm' && styles.tabTextActive]}>
              2. ຕັ້ງລະຫັດຜ່ານໃໝ່
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          {Boolean(errorMessage) && (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          )}

          {Boolean(successMessage) && (
            <View style={styles.successBanner}>
              <Text style={styles.successText}>{successMessage}</Text>
              <TouchableOpacity
                style={styles.nextStepBtn}
                onPress={() => switchStep('confirm')}
                activeOpacity={0.8}
              >
                <Text style={styles.nextStepText}>ໄປຂັ້ນຕອນປ້ອນ UID ແລະ Token →</Text>
              </TouchableOpacity>
            </View>
          )}

          {step === 'request' ? (
            <>
              <Input
                label="ອີເມວທີ່ລົງທະບຽນ"
                placeholder="example@company.la"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                leftIcon={<Mail size={18} color={colors.textMuted} />}
              />
              <Button
                title="ສົ່ງຄຳຂໍຣີເຊັດລະຫັດຜ່ານ"
                onPress={handleRequestReset}
                loading={loading}
              />
            </>
          ) : (
            <>
              <Input
                label="ລະຫັດ UID"
                placeholder="ປ້ອນ UID ຈາກອີເມວ..."
                value={uid}
                onChangeText={setUid}
                autoCapitalize="none"
                autoCorrect={false}
                leftIcon={<ShieldCheck size={18} color={colors.textMuted} />}
              />
              <Input
                label="ລະຫັດ Token"
                placeholder="ປ້ອນ Token ຈາກອີເມວ..."
                value={token}
                onChangeText={setToken}
                autoCapitalize="none"
                autoCorrect={false}
                leftIcon={<KeyRound size={18} color={colors.textMuted} />}
              />
              <Input
                label="ລະຫັດຜ່ານໃໝ່"
                placeholder="ປ້ອນລະຫັດຜ່ານໃໝ່..."
                value={newPassword}
                onChangeText={setNewPassword}
                secureTextEntry={!showNewPassword}
                leftIcon={<KeyRound size={18} color={colors.textMuted} />}
                rightAccessory={
                  <TouchableOpacity
                    onPress={() => setShowNewPassword((prev) => !prev)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessibilityLabel={showNewPassword ? 'ເຊື່ອງລະຫັດຜ່ານ' : 'ສະແດງລະຫັດຜ່ານ'}
                  >
                    {showNewPassword ? (
                      <EyeOff size={18} color={colors.textMuted} />
                    ) : (
                      <Eye size={18} color={colors.textMuted} />
                    )}
                  </TouchableOpacity>
                }
              />
              <Input
                label="ຢືນຢັນລະຫັດຜ່ານໃໝ່"
                placeholder="ປ້ອນລະຫັດຜ່ານໃໝ່ອີກຄັ້ງ..."
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry={!showConfirmPassword}
                leftIcon={<KeyRound size={18} color={colors.textMuted} />}
                rightAccessory={
                  <TouchableOpacity
                    onPress={() => setShowConfirmPassword((prev) => !prev)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessibilityLabel={showConfirmPassword ? 'ເຊື່ອງລະຫັດຜ່ານ' : 'ສະແດງລະຫັດຜ່ານ'}
                  >
                    {showConfirmPassword ? (
                      <EyeOff size={18} color={colors.textMuted} />
                    ) : (
                      <Eye size={18} color={colors.textMuted} />
                    )}
                  </TouchableOpacity>
                }
              />
              <Button
                title="ຢືນຢັນຕັ້ງລະຫັດຜ່ານໃໝ່"
                onPress={handleConfirmReset}
                loading={loading}
              />
            </>
          )}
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
    padding: spacing.xl,
    justifyContent: 'center',
  },
  backLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    alignSelf: 'flex-start',
    marginBottom: spacing.base,
  },
  backLinkText: {
    ...textStyles.bodySemiBold,
    fontSize: 14,
    color: colors.primary,
  },
  header: {
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  title: {
    ...textStyles.h1,
    color: colors.textPrimary,
    marginTop: spacing.md,
    textAlign: 'center',
  },
  subtitle: {
    ...textStyles.caption,
    fontSize: 13,
    color: colors.textSubtle,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  tabsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.base,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  tabBtnActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  tabText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSecondary,
  },
  tabTextActive: {
    color: colors.onPrimary,
  },
  card: {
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
    marginBottom: spacing.md,
  },
  errorText: {
    ...textStyles.caption,
    fontSize: 13,
    color: colors.danger,
  },
  successBanner: {
    backgroundColor: colors.successLight,
    borderWidth: 1,
    borderColor: colors.success,
    borderRadius: radii.sm,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  successText: {
    ...textStyles.caption,
    fontSize: 13,
    color: colors.success,
  },
  nextStepBtn: {
    marginTop: spacing.sm,
  },
  nextStepText: {
    ...textStyles.bodySemiBold,
    fontSize: 13,
    color: colors.primary,
  },
});

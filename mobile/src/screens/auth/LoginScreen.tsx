import React, { useEffect, useState } from 'react';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Check,
  Eye,
  EyeOff,
  Home,
  KeyRound,
  User as UserIcon,
  X,
} from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { BrandLogo } from '../../components/common/BrandLogo';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { extractApiErrorMessage } from '../../services/api/client';
import { storage, type RememberedAccount } from '../../services/storage';
import type { AuthStackParamList } from '../../navigation/types';
import {
  colors,
  fontFamilies,
  radii,
  shadows,
  spacing,
  textStyles,
} from '../../theme';

type LoginNavProp = NativeStackNavigationProp<AuthStackParamList, 'Login'>;

export const LoginScreen = () => {
  const navigation = useNavigation<LoginNavProp>();
  const insets = useSafeAreaInsets();
  const { login } = useAuth();

  const [rememberedAccount, setRememberedAccount] =
    useState<RememberedAccount | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    void storage.getRememberedAccount().then((saved) => {
      if (!active || !saved) return;
      setRememberedAccount(saved);
      setUsername(saved.identifier);
      setRememberMe(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSwitchAccount = () => {
    setRememberedAccount(null);
    setUsername('');
    setPassword('');
    setErrorMessage(null);
    void storage.clearRememberedAccount();
  };

  const handleLogin = async () => {
    setErrorMessage(null);
    const activeIdentifier = (rememberedAccount?.identifier || username).trim();
    if (!activeIdentifier || !password) {
      setErrorMessage('ກະລຸນາປ້ອນຊື່ຜູ້ໃຊ້ ຫຼື ອີເມວ ແລະ ລະຫັດຜ່ານ');
      return;
    }

    setLoading(true);
    try {
      const res = await login(activeIdentifier, password);
      if (rememberMe) {
        await storage.saveRememberedAccount({
          identifier: activeIdentifier,
          fullName: res.user?.fullName || rememberedAccount?.fullName,
          department: res.user?.department ?? rememberedAccount?.department,
        });
      } else {
        await storage.clearRememberedAccount();
      }

      if (res.require2fa && res.tempToken) {
        navigation.navigate('TwoFactor', { tempToken: res.tempToken });
      }
    } catch (error: unknown) {
      setErrorMessage(
        extractApiErrorMessage(error, 'ຊື່ຜູ້ໃຊ້ ຫຼື ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ')
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View>
          {/* Curved Royal-Blue Brand Header */}
          <View
            style={[
              styles.blueHeader,
              { paddingTop: Math.max(insets.top, spacing.md) + spacing.sm },
            ]}
          >
            <TouchableOpacity
              style={styles.welcomePill}
              onPress={() => navigation.navigate('Welcome')}
              activeOpacity={0.8}
            >
              <Home size={15} color={colors.onPrimary} />
              <Text style={styles.welcomePillText}>ໜ້າແນະນຳ</Text>
            </TouchableOpacity>

            <View style={styles.header}>
              <BrandLogo size={68} variant="inverse" />
              <Text style={styles.appTitle}>SkyDocs</Text>
              <Text style={styles.subtitle}>
                ລະບົບບໍລິຫານຈັດການເອກະສານອິເລັກໂຕຣນິກ
              </Text>
            </View>
          </View>

          {/* Unified Floating White Auth Card */}
          <View style={styles.formCard}>
            {Boolean(errorMessage) && (
              <View style={styles.errorBanner}>
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            )}

            {rememberedAccount ? (
              <View style={styles.rememberedCard}>
                <View style={styles.rememberedLeft}>
                  <View style={styles.rememberedAvatar}>
                    <UserIcon size={20} color={colors.primary} />
                  </View>
                  <View style={styles.rememberedTextWrap}>
                    <Text style={styles.rememberedName} numberOfLines={1}>
                      {rememberedAccount.fullName || rememberedAccount.identifier}
                    </Text>
                    <Text style={styles.rememberedIdentifier} numberOfLines={1}>
                      {rememberedAccount.identifier}
                      {rememberedAccount.department
                        ? ` • ${rememberedAccount.department}`
                        : ''}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  style={styles.clearAccountBtn}
                  onPress={handleSwitchAccount}
                  accessibilityLabel="ສະຫຼັບບັນຊີຜູ້ໃຊ້"
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <X size={16} color={colors.textSubtle} />
                </TouchableOpacity>
              </View>
            ) : (
              <Input
                label="ຊື່ຜູ້ໃຊ້ງານ ຫຼື ອີເມວ"
                placeholder="ປ້ອນຊື່ຜູ້ໃຊ້ ຫຼື ອີເມວ..."
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
                autoCorrect={false}
                leftIcon={<UserIcon size={18} color={colors.textMuted} />}
              />
            )}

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
                  accessibilityLabel={
                    showPassword ? 'ເຊື່ອງລະຫັດຜ່ານ' : 'ສະແດງລະຫັດຜ່ານ'
                  }
                >
                  {showPassword ? (
                    <EyeOff size={18} color={colors.textMuted} />
                  ) : (
                    <Eye size={18} color={colors.textMuted} />
                  )}
                </TouchableOpacity>
              }
            />

            {/* Remember Me Checkbox + Forgot Password Link */}
            <View style={styles.optionsRow}>
              <TouchableOpacity
                style={styles.rememberCheckRow}
                onPress={() => setRememberMe((prev) => !prev)}
                activeOpacity={0.8}
              >
                <View
                  style={[
                    styles.checkbox,
                    rememberMe && styles.checkboxChecked,
                  ]}
                >
                  {rememberMe && <Check size={13} color={colors.onPrimary} />}
                </View>
                <Text style={styles.rememberText}>ຈື່ບັນຊີນີ້ໄວ້</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => navigation.navigate('ForgotPassword')}
                activeOpacity={0.75}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={styles.forgotLinkText}>ລືມລະຫັດຜ່ານ?</Text>
              </TouchableOpacity>
            </View>

            <Button
              title="ເຂົ້າສູ່ລະບົບ"
              onPress={handleLogin}
              loading={loading}
              style={styles.submitButton}
            />

            {rememberedAccount && (
              <Button
                title="ປ່ຽນບັນຊີຜູ້ໃຊ້"
                variant="outline"
                onPress={handleSwitchAccount}
                style={styles.switchButton}
              />
            )}
          </View>
        </View>

        {/* Clean Bottom Organization Notice */}
        <View
          style={[
            styles.bottomFooter,
            { paddingBottom: Math.max(insets.bottom, spacing.lg) },
          ]}
        >
          <Text style={styles.footerText}>
            ບັນຊີຜູ້ໃຊ້ອົງກອນ SkyDocs?{' '}
            <Text style={styles.footerHighlight}>
              ຕິດຕໍ່ຜູ້ດູແລລະບົບ ພະແນກໄອທີ
            </Text>
          </Text>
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
    justifyContent: 'space-between',
  },
  blueHeader: {
    backgroundColor: colors.primary,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    paddingHorizontal: spacing.lg,
    paddingBottom: 68,
  },
  welcomePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.headerTint,
    borderWidth: 1,
    borderColor: colors.headerBorder,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radii.pill,
  },
  welcomePillText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 12,
    lineHeight: 18,
    color: colors.onPrimary,
  },
  header: {
    alignItems: 'center',
    marginTop: spacing.lg,
  },
  appTitle: {
    fontFamily: fontFamilies.latinBold,
    fontSize: 28,
    lineHeight: 36,
    color: colors.onPrimary,
    letterSpacing: 0.6,
    marginTop: spacing.md,
  },
  subtitle: {
    ...textStyles.body,
    fontSize: 13,
    lineHeight: 20,
    color: colors.headerMuted,
    marginTop: 4,
    textAlign: 'center',
  },
  formCard: {
    backgroundColor: colors.surface,
    marginHorizontal: spacing.base,
    marginTop: -42,
    padding: spacing.lg,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.lg,
  },
  errorBanner: {
    backgroundColor: colors.dangerLight,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.base,
  },
  errorText: {
    ...textStyles.caption,
    fontSize: 13,
    color: colors.danger,
  },
  rememberedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.primaryLight,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.base,
    gap: spacing.sm,
  },
  rememberedLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  rememberedAvatar: {
    width: 40,
    height: 40,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rememberedTextWrap: {
    flex: 1,
  },
  rememberedName: {
    fontFamily: fontFamilies.laoBold,
    fontSize: 14,
    lineHeight: 20,
    color: colors.primaryDeep,
  },
  rememberedIdentifier: {
    ...textStyles.caption,
    fontSize: 12,
    color: colors.textSubtle,
  },
  clearAccountBtn: {
    width: 28,
    height: 28,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  passwordInput: {
    marginBottom: spacing.sm,
  },
  optionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
    marginBottom: spacing.lg,
  },
  rememberCheckRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: radii.sm,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  rememberText: {
    fontFamily: fontFamilies.laoMedium,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSecondary,
  },
  forgotLinkText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 13,
    lineHeight: 20,
    color: colors.primary,
  },
  submitButton: {
    height: 50,
    borderRadius: radii.md,
  },
  switchButton: {
    marginTop: spacing.sm,
    height: 46,
    borderRadius: radii.md,
  },
  bottomFooter: {
    paddingTop: spacing.xl,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
  },
  footerText: {
    fontFamily: fontFamilies.laoRegular,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSubtle,
    textAlign: 'center',
  },
  footerHighlight: {
    fontFamily: fontFamilies.laoBold,
    color: colors.primary,
  },
});

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Modal,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import {
  useNavigation,
  type CompositeNavigationProp,
} from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import {
  Bell,
  Camera,
  ChevronRight,
  Eye,
  EyeOff,
  Globe,
  History,
  KeyRound,
  Lock,
  LogOut,
  PenTool,
  ShieldCheck,
  Stamp,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { ProtectedImage } from '../../components/common/ProtectedImage';
import { authApi } from '../../services/api/auth.api';
import { extractApiErrorMessage } from '../../services/api/client';
import { showAlert, showConfirm } from '../../services/alertHelper';
import type { Setup2FAResponse } from '../../types/auth';
import type {
  AppTabParamList,
  RootStackParamList,
} from '../../navigation/types';
import {
  colors,
  fontFamilies,
  radii,
  shadows,
  spacing,
  textStyles,
} from '../../theme';

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
const ALLOWED_IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'];

const ROLE_LABELS: Record<string, string> = {
  admin: 'ຜູ້ດູແລລະບົບ',
  ceo: 'ຜູ້ອຳນວຍການ',
  manager: 'ຫົວໜ້າພະແນກ',
  employee: 'ພະນັກງານ',
};

const isValidImageAsset = (asset: DocumentPicker.DocumentPickerAsset): boolean => {
  const mime = (asset.mimeType || '').toLowerCase();
  const name = (asset.name || '').toLowerCase();
  return (
    ALLOWED_IMAGE_MIME_TYPES.includes(mime) ||
    ALLOWED_IMAGE_EXTENSIONS.some((ext) => name.endsWith(ext))
  );
};

interface SettingsRowProps {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  rightText?: string;
  badgeText?: string;
  badgeTone?: 'success' | 'warning';
  isLast?: boolean;
  onPress: () => void;
}

const SettingsRow: React.FC<SettingsRowProps> = ({
  icon,
  title,
  subtitle,
  rightText,
  badgeText,
  badgeTone = 'warning',
  isLast = false,
  onPress,
}) => (
  <TouchableOpacity
    style={[styles.rowItem, !isLast && styles.rowBorder]}
    onPress={onPress}
    activeOpacity={0.7}
  >
    <View style={styles.rowIconWrap}>{icon}</View>
    <View style={styles.rowTextWrap}>
      <Text style={styles.rowTitle}>{title}</Text>
      {Boolean(subtitle) && <Text style={styles.rowSubtitle}>{subtitle}</Text>}
    </View>
    {Boolean(badgeText) && (
      <View
        style={[
          styles.rowBadge,
          {
            backgroundColor:
              badgeTone === 'success' ? colors.successLight : colors.warningLight,
          },
        ]}
      >
        <Text
          style={[
            styles.rowBadgeText,
            { color: badgeTone === 'success' ? colors.success : colors.warning },
          ]}
        >
          {badgeText}
        </Text>
      </View>
    )}
    {Boolean(rightText) && <Text style={styles.rowRightText}>{rightText}</Text>}
    <ChevronRight size={18} color={colors.textMuted} />
  </TouchableOpacity>
);

type ActiveModal = 'account' | 'password' | 'security' | null;

type ProfileNavProp = CompositeNavigationProp<
  BottomTabNavigationProp<AppTabParamList, 'ProfileTab'>,
  NativeStackNavigationProp<RootStackParamList>
>;

export const ProfileScreen = () => {
  const navigation = useNavigation<ProfileNavProp>();
  const insets = useSafeAreaInsets();
  const { user, avatarVersion, refreshProfile, logout } = useAuth();

  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  // Profile edit form state
  const [firstName, setFirstName] = useState(user?.firstName || '');
  const [lastName, setLastName] = useState(user?.lastName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);

  // Change password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPwd, setShowCurrentPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  // 2FA management state
  const [loading2faSetup, setLoading2faSetup] = useState(false);
  const [setupData, setSetupData] = useState<Setup2FAResponse | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [confirming2fa, setConfirming2fa] = useState(false);
  const [disablePassword, setDisablePassword] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [showDisablePwd, setShowDisablePwd] = useState(false);
  const [disabling2fa, setDisabling2fa] = useState(false);
  const [twoFaError, setTwoFaError] = useState<string | null>(null);
  const [twoFaSuccess, setTwoFaSuccess] = useState<string | null>(null);

  const userProfileKey = `${user?.firstName ?? ''}|${user?.lastName ?? ''}|${user?.email ?? ''}`;
  const [syncedUserKey, setSyncedUserKey] = useState(userProfileKey);

  if (syncedUserKey !== userProfileKey) {
    setSyncedUserKey(userProfileKey);
    setFirstName(user?.firstName || '');
    setLastName(user?.lastName || '');
    setEmail(user?.email || '');
  }

  const roleLabel = (user?.role && ROLE_LABELS[user.role]) || user?.role || 'ພະນັກງານ';
  const is2faEnabled = Boolean(user?.is2faEnabled);
  const isPrivilegedRole = user?.role === 'ceo' || user?.role === 'admin';
  const canViewAuditLogs =
    user?.role === 'admin' || user?.role === 'manager' || user?.role === 'ceo';

  const navigateToTarget = (
    screenName:
      | 'PersonalSignatures'
      | 'OrganizationStamps'
      | 'Trash'
      | 'AuditLogs'
  ) => {
    navigation.navigate(screenName);
  };

  const navigateToNotifications = () => {
    navigation.navigate('NotificationList');
  };

  const handlePickAndUploadAvatar = async () => {
    setAvatarError(null);
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['image/png', 'image/jpeg', 'image/webp'],
      });
      if (res.canceled || !res.assets || res.assets.length === 0) {
        return;
      }

      const asset = res.assets[0];
      if (!isValidImageAsset(asset)) {
        setAvatarError('ຮອງຮັບສະເພາະໄຟລ໌ຮູບພາບ PNG, JPEG ຫຼື WEBP ເທົ່ານັ້ນ');
        return;
      }
      if (asset.size && asset.size > MAX_AVATAR_BYTES) {
        setAvatarError('ຂະໜາດຮູບໂປຣໄຟລ໌ຕ້ອງບໍ່ເກີນ 5 MB');
        return;
      }

      setUploadingAvatar(true);
      const formData = new FormData();
      if (Platform.OS === 'web' && asset.file) {
        formData.append('avatar', asset.file);
      } else {
        formData.append('avatar', {
          uri: asset.uri,
          name: asset.name || 'avatar.png',
          type: asset.mimeType || 'image/png',
        } as unknown as Blob);
      }

      await authApi.uploadAvatar(formData);
      await refreshProfile();
      showAlert('ສຳເລັດ', 'ອັບເດດຮູບໂປຣໄຟລ໌ຮຽບຮ້ອຍແລ້ວ');
    } catch (error: unknown) {
      setAvatarError(extractApiErrorMessage(error, 'ບໍ່ສາມາດອັບໂຫຼດຮູບໂປຣໄຟລ໌ໄດ້'));
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleUpdateProfile = async () => {
    setProfileError(null);
    setProfileSuccess(null);

    const trimmedEmail = email.trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setProfileError('ຮູບແບບອີເມວບໍ່ຖືກຕ້ອງ');
      return;
    }

    setSavingProfile(true);
    try {
      await authApi.updateMe({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: trimmedEmail,
      });
      await refreshProfile();
      setProfileSuccess('ບັນທຶກຂໍ້ມູນສ່ວນຕົວສຳເລັດແລ້ວ');
    } catch (error: unknown) {
      setProfileError(extractApiErrorMessage(error, 'ບໍ່ສາມາດອັບເດດຂໍ້ມູນສ່ວນຕົວໄດ້'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async () => {
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError('ກະລຸນາປ້ອນລະຫັດຜ່ານເກົ່າ, ລະຫັດຜ່ານໃໝ່ ແລະ ຢືນຢັນລະຫັດຜ່ານ');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('ລະຫັດຜ່ານໃໝ່ ແລະ ການຢືນຢັນລະຫັດຜ່ານບໍ່ກົງກັນ');
      return;
    }

    setSavingPassword(true);
    try {
      const res = await authApi.changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSuccess(res.message || 'ປ່ຽນລະຫັດຜ່ານສຳເລັດແລ້ວ');
    } catch (error: unknown) {
      setPasswordError(extractApiErrorMessage(error, 'ບໍ່ສາມາດປ່ຽນລະຫັດຜ່ານໄດ້'));
    } finally {
      setSavingPassword(false);
    }
  };

  const handleStart2faSetup = async () => {
    setTwoFaError(null);
    setTwoFaSuccess(null);
    setLoading2faSetup(true);
    try {
      const data = await authApi.get2faSetup();
      if (data.isEnabled) {
        await refreshProfile();
        setSetupData(null);
      } else {
        setSetupData(data);
        setTotpCode('');
      }
    } catch (error: unknown) {
      setTwoFaError(extractApiErrorMessage(error, 'ບໍ່ສາມາດໂຫຼດຂໍ້ມູນຕັ້ງຄ່າ 2FA ໄດ້'));
    } finally {
      setLoading2faSetup(false);
    }
  };

  const handleConfirm2faSetup = async () => {
    setTwoFaError(null);
    setTwoFaSuccess(null);
    const cleanCode = totpCode.trim();
    if (cleanCode.length !== 6) {
      setTwoFaError('ກະລຸນາປ້ອນລະຫັດ TOTP 6 ຕົວເລກ');
      return;
    }

    setConfirming2fa(true);
    try {
      await authApi.confirm2faSetup(cleanCode);
      await refreshProfile();
      setSetupData(null);
      setTotpCode('');
      setTwoFaSuccess('ເປີດໃຊ້ງານ 2FA ສຳເລັດແລ້ວ');
    } catch (error: unknown) {
      setTwoFaError(extractApiErrorMessage(error, 'ລະຫັດ 2FA ບໍ່ຖືກຕ້ອງ ຫຼື ໝົດອາຍຸແລ້ວ'));
    } finally {
      setConfirming2fa(false);
    }
  };

  const handleDisable2fa = () => {
    setTwoFaError(null);
    setTwoFaSuccess(null);

    if (!disablePassword) {
      setTwoFaError('ກະລຸນາປ້ອນລະຫັດຜ່ານປັດຈຸບັນເພື່ອປິດ 2FA');
      return;
    }
    const cleanCode = disableCode.trim();
    if (cleanCode && cleanCode.length !== 6) {
      setTwoFaError('ລະຫັດ TOTP ຕ້ອງມີ 6 ຕົວເລກ (ຫຼື ປ່ອຍວ່າງໄວ້)');
      return;
    }

    showConfirm(
      'ປິດການໃຊ້ງານ 2FA',
      'ທ່ານແນ່ໃຈບໍ່ວ່າຕ້ອງການປິດລະບົບຢືນຢັນຕົວຕົນ 2FA?',
      'ປິດ 2FA',
      () => {
        void (async () => {
          setDisabling2fa(true);
          try {
            await authApi.disable2fa({
              password: disablePassword,
              ...(cleanCode ? { code: cleanCode } : {}),
            });
            await refreshProfile();
            setDisablePassword('');
            setDisableCode('');
            setTwoFaSuccess('ປິດການໃຊ້ງານ 2FA ສຳເລັດແລ້ວ');
          } catch (error: unknown) {
            setTwoFaError(extractApiErrorMessage(error, 'ບໍ່ສາມາດປິດການໃຊ້ງານ 2FA ໄດ້'));
          } finally {
            setDisabling2fa(false);
          }
        })();
      },
      true
    );
  };

  const handleLogout = () => {
    showConfirm(
      'ອອກຈາກລະບົບ',
      'ທ່ານແນ່ໃຈບໍ່ວ່າຕ້ອງການອອກຈາກລະບົບ?',
      'ອອກຈາກລະບົບ',
      () => {
        void logout();
      },
      true,
      'logout'
    );
  };

  const closeModal = () => {
    setActiveModal(null);
    setProfileError(null);
    setProfileSuccess(null);
    setPasswordError(null);
    setPasswordSuccess(null);
    setTwoFaError(null);
    setTwoFaSuccess(null);
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, spacing.lg) + spacing.base },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Clean Centered Avatar + Name + Role Header */}
        <View style={styles.profileHero}>
          <TouchableOpacity
            style={styles.avatarTouch}
            onPress={handlePickAndUploadAvatar}
            disabled={uploadingAvatar}
            activeOpacity={0.8}
          >
            <ProtectedImage
              uri={user?.avatarUrl}
              refreshKey={avatarVersion}
              resizeMode="cover"
              style={styles.avatarImage}
              containerStyle={styles.avatarCircle}
              fallback={<UserIcon size={44} color={colors.primary} />}
            />
            <View style={styles.cameraBadge}>
              {uploadingAvatar ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <Camera size={14} color={colors.onPrimary} />
              )}
            </View>
          </TouchableOpacity>

          <Text style={styles.name}>{user?.fullName || user?.username || '-'}</Text>
          <Text style={styles.identityMeta}>
            {user?.email || user?.username || '-'}
            {user?.department ? ` • ${user.department}` : ''}
          </Text>
          <View style={styles.rolePill}>
            <Text style={styles.rolePillText}>{roleLabel}</Text>
          </View>

          {Boolean(avatarError) && (
            <View style={[styles.errorBanner, styles.heroError]}>
              <Text style={styles.errorBannerText}>{avatarError}</Text>
            </View>
          )}
        </View>

        {/* Section 1: Account */}
        <Text style={styles.groupHeading}>ບັນຊີ ແລະ ຄວາມປອດໄພ</Text>
        <View style={styles.groupCard}>
          <SettingsRow
            icon={<UserIcon size={19} color={colors.textPrimary} />}
            title="ຂໍ້ມູນສ່ວນຕົວ"
            subtitle={user?.email || 'ອັບເດດຊື່, ນາມສະກຸນ ແລະ ອີເມວ'}
            onPress={() => setActiveModal('account')}
          />
          <SettingsRow
            icon={
              <ShieldCheck
                size={19}
                color={is2faEnabled ? colors.success : colors.warning}
              />
            }
            title="ການຢືນຢັນ 2 ຂັ້ນຕອນ 2FA"
            badgeText={is2faEnabled ? 'ເປີດແລ້ວ' : 'ຍັງບໍ່ເປີດ'}
            badgeTone={is2faEnabled ? 'success' : 'warning'}
            onPress={() => setActiveModal('security')}
          />
          <SettingsRow
            icon={<Lock size={19} color={colors.textPrimary} />}
            title="ປ່ຽນລະຫັດຜ່ານ"
            onPress={() => setActiveModal('password')}
            isLast
          />
        </View>

        {/* Section 2: Signatures & Stamps */}
        <Text style={styles.groupHeading}>ລາຍເຊັນ ແລະ ຕາຈຳ</Text>
        <View style={styles.groupCard}>
          <SettingsRow
            icon={<PenTool size={19} color={colors.primary} />}
            title="ລາຍເຊັນສ່ວນຕົວ"
            subtitle="ຈັດການລາຍເຊັນປະຈຳຕົວ ແລະ ລາຍເຊັນຫຼັກ"
            onPress={() => navigateToTarget('PersonalSignatures')}
            isLast={!isPrivilegedRole}
          />
          {isPrivilegedRole && (
            <SettingsRow
              icon={<Stamp size={19} color={colors.primary} />}
              title="ຕາຈຳອົງກອນ ແລະ ພະແນກ"
              subtitle="ສຳລັບຜູ້ອຳນວຍການ ແລະ ຜູ້ດູແລລະບົບ"
              onPress={() => navigateToTarget('OrganizationStamps')}
              isLast
            />
          )}
        </View>

        {/* Section 3: Preferences & System */}
        <Text style={styles.groupHeading}>ການຕັ້ງຄ່າ ແລະ ລະບົບ</Text>
        <View style={styles.groupCard}>
          <SettingsRow
            icon={<Bell size={19} color={colors.textPrimary} />}
            title="ການແຈ້ງເຕືອນ"
            onPress={navigateToNotifications}
          />
          <SettingsRow
            icon={<Globe size={19} color={colors.textPrimary} />}
            title="ພາສາຂອງແອັບ"
            rightText="ພາສາລາວ"
            onPress={() =>
              showAlert('ພາສາຂອງລະບົບ', 'ເວີຊັນປັດຈຸບັນຕັ້ງຄ່າເປັນພາສາລາວມາດຕະຖານ')
            }
          />
          <SettingsRow
            icon={<Trash2 size={19} color={colors.danger} />}
            title="ຖັງຂີ້ເຫຍື້ອ"
            onPress={() => navigateToTarget('Trash')}
            isLast={!canViewAuditLogs}
          />
          {canViewAuditLogs && (
            <SettingsRow
              icon={<History size={19} color={colors.textPrimary} />}
              title="ບັນທຶກການນຳໃຊ້ລະບົບ"
              onPress={() => navigateToTarget('AuditLogs')}
              isLast
            />
          )}
        </View>

        {/* Sign Out Card */}
        <TouchableOpacity
          style={styles.logoutCard}
          onPress={handleLogout}
          activeOpacity={0.75}
        >
          <LogOut size={19} color={colors.danger} />
          <Text style={styles.logoutText}>ອອກຈາກລະບົບ</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Sub-Panels Modal (Account Info / Password / 2FA) */}
      <Modal
        visible={activeModal !== null}
        animationType="slide"
        transparent
        onRequestClose={closeModal}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {activeModal === 'account'
                  ? 'ຂໍ້ມູນສ່ວນຕົວ'
                  : activeModal === 'password'
                    ? 'ປ່ຽນລະຫັດຜ່ານ'
                    : 'ການຢືນຢັນ 2 ຂັ້ນຕອນ 2FA'}
              </Text>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={closeModal}
                accessibilityLabel="ປິດໜ້າຕ່າງ"
              >
                <X size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {activeModal === 'account' && (
                <View>
                  {Boolean(profileError) && (
                    <View style={styles.errorBanner}>
                      <Text style={styles.errorBannerText}>{profileError}</Text>
                    </View>
                  )}
                  {Boolean(profileSuccess) && (
                    <View style={styles.successBanner}>
                      <Text style={styles.successBannerText}>{profileSuccess}</Text>
                    </View>
                  )}

                  <Input
                    label="ຊື່ແທ້"
                    placeholder="ປ້ອນຊື່..."
                    value={firstName}
                    onChangeText={setFirstName}
                  />
                  <Input
                    label="ນາມສະກຸນ"
                    placeholder="ປ້ອນນາມສະກຸນ..."
                    value={lastName}
                    onChangeText={setLastName}
                  />
                  <Input
                    label="ອີເມວ"
                    placeholder="example@domain.com"
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />

                  <Button
                    title="ບັນທຶກຂໍ້ມູນສ່ວນຕົວ"
                    onPress={handleUpdateProfile}
                    loading={savingProfile}
                  />
                </View>
              )}

              {activeModal === 'password' && (
                <View>
                  {Boolean(passwordError) && (
                    <View style={styles.errorBanner}>
                      <Text style={styles.errorBannerText}>{passwordError}</Text>
                    </View>
                  )}
                  {Boolean(passwordSuccess) && (
                    <View style={styles.successBanner}>
                      <Text style={styles.successBannerText}>{passwordSuccess}</Text>
                    </View>
                  )}

                  <Input
                    label="ລະຫັດຜ່ານປັດຈຸບັນ"
                    placeholder="ປ້ອນລະຫັດຜ່ານປັດຈຸບັນ"
                    value={currentPassword}
                    onChangeText={setCurrentPassword}
                    secureTextEntry={!showCurrentPwd}
                    rightAccessory={
                      <TouchableOpacity onPress={() => setShowCurrentPwd((v) => !v)}>
                        {showCurrentPwd ? (
                          <EyeOff size={18} color={colors.textSubtle} />
                        ) : (
                          <Eye size={18} color={colors.textSubtle} />
                        )}
                      </TouchableOpacity>
                    }
                  />
                  <Input
                    label="ລະຫັດຜ່ານໃໝ່"
                    placeholder="ປ້ອນລະຫັດຜ່ານໃໝ່"
                    value={newPassword}
                    onChangeText={setNewPassword}
                    secureTextEntry={!showNewPwd}
                    rightAccessory={
                      <TouchableOpacity onPress={() => setShowNewPwd((v) => !v)}>
                        {showNewPwd ? (
                          <EyeOff size={18} color={colors.textSubtle} />
                        ) : (
                          <Eye size={18} color={colors.textSubtle} />
                        )}
                      </TouchableOpacity>
                    }
                  />
                  <Input
                    label="ຢືນຢັນລະຫັດຜ່ານໃໝ່"
                    placeholder="ປ້ອນລະຫັດຜ່ານໃໝ່ອີກຄັ້ງ"
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    secureTextEntry={!showConfirmPwd}
                    rightAccessory={
                      <TouchableOpacity onPress={() => setShowConfirmPwd((v) => !v)}>
                        {showConfirmPwd ? (
                          <EyeOff size={18} color={colors.textSubtle} />
                        ) : (
                          <Eye size={18} color={colors.textSubtle} />
                        )}
                      </TouchableOpacity>
                    }
                  />

                  <Button
                    title="ບັນທຶກລະຫັດຜ່ານໃໝ່"
                    onPress={handleChangePassword}
                    loading={savingPassword}
                  />
                </View>
              )}

              {activeModal === 'security' && (
                <View>
                  {Boolean(twoFaError) && (
                    <View style={styles.errorBanner}>
                      <Text style={styles.errorBannerText}>{twoFaError}</Text>
                    </View>
                  )}
                  {Boolean(twoFaSuccess) && (
                    <View style={styles.successBanner}>
                      <Text style={styles.successBannerText}>{twoFaSuccess}</Text>
                    </View>
                  )}

                  {!is2faEnabled ? (
                    !setupData ? (
                      <View>
                        <Text style={styles.helperText}>
                          ເພີ່ມຄວາມປອດໄພໃຫ້ບັນຊີດ້ວຍລະຫັດ TOTP 6 ຕົວເລກຈາກແອັບ Authenticator
                        </Text>
                        <Button
                          title="ເລີ່ມຕັ້ງຄ່າ 2FA"
                          onPress={handleStart2faSetup}
                          loading={loading2faSetup}
                        />
                      </View>
                    ) : (
                      <View>
                        <Text style={styles.helperText}>
                          ສະແກນ QR ດ້ວຍແອັບ Authenticator ຫຼື ນຳໃຊ້ລະຫັດລັບດ້ານລຸ່ມ ແລ້ວປ້ອນລະຫັດ 6 ຕົວເລກເພື່ອຢືນຢັນ
                        </Text>

                        {Boolean(setupData.qrCodeBase64) && (
                          <View style={styles.qrContainer}>
                            <Image
                              source={{
                                uri: `data:image/png;base64,${setupData.qrCodeBase64}`,
                              }}
                              style={styles.qrImage}
                              resizeMode="contain"
                            />
                          </View>
                        )}

                        {Boolean(setupData.secretKey) && (
                          <View style={styles.secretBox}>
                            <View style={styles.secretLabelRow}>
                              <KeyRound size={14} color={colors.textSubtle} />
                              <Text style={styles.secretLabel}>
                                ລະຫັດລັບ (ກົດຄ້າງເພື່ອຄັດລອກ):
                              </Text>
                            </View>
                            <Text selectable style={styles.secretKeyText}>
                              {setupData.secretKey}
                            </Text>
                          </View>
                        )}

                        <Input
                          label="ລະຫັດຢືນຢັນ TOTP 6 ຕົວເລກ"
                          placeholder="000000"
                          value={totpCode}
                          onChangeText={(text) =>
                            setTotpCode(text.replace(/[^0-9]/g, ''))
                          }
                          keyboardType="number-pad"
                          maxLength={6}
                          style={styles.totpInput}
                        />

                        <View style={styles.actionRow}>
                          <Button
                            title="ຍົກເລີກ"
                            variant="outline"
                            onPress={() => {
                              setSetupData(null);
                              setTotpCode('');
                              setTwoFaError(null);
                            }}
                            style={styles.flexBtn}
                          />
                          <Button
                            title="ຢືນຢັນ"
                            onPress={handleConfirm2faSetup}
                            loading={confirming2fa}
                            style={styles.flexBtn}
                          />
                        </View>
                      </View>
                    )
                  ) : (
                    <View>
                      <Text style={styles.helperText}>
                        ຫາກຕ້ອງການປິດການໃຊ້ງານ 2FA ກະລຸນາຢືນຢັນດ້ວຍລະຫັດຜ່ານປັດຈຸບັນ
                      </Text>
                      <Input
                        label="ລະຫັດຜ່ານປັດຈຸບັນ *"
                        placeholder="ປ້ອນລະຫັດຜ່ານ"
                        value={disablePassword}
                        onChangeText={setDisablePassword}
                        secureTextEntry={!showDisablePwd}
                        rightAccessory={
                          <TouchableOpacity
                            onPress={() => setShowDisablePwd((v) => !v)}
                          >
                            {showDisablePwd ? (
                              <EyeOff size={18} color={colors.textSubtle} />
                            ) : (
                              <Eye size={18} color={colors.textSubtle} />
                            )}
                          </TouchableOpacity>
                        }
                      />
                      <Input
                        label="ລະຫັດ TOTP 6 ຕົວເລກ (ທາງເລືອກ)"
                        placeholder="000000"
                        value={disableCode}
                        onChangeText={(text) =>
                          setDisableCode(text.replace(/[^0-9]/g, ''))
                        }
                        keyboardType="number-pad"
                        maxLength={6}
                        style={styles.totpInput}
                      />
                      <Button
                        title="ປິດການໃຊ້ງານ 2FA"
                        variant="danger"
                        onPress={handleDisable2fa}
                        loading={disabling2fa}
                      />
                    </View>
                  )}
                </View>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: spacing.base,
    paddingTop: spacing.lg,
  },
  profileHero: {
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  avatarTouch: {
    position: 'relative',
    marginBottom: spacing.md,
  },
  avatarCircle: {
    width: 96,
    height: 96,
    borderRadius: radii.pill,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 3,
    borderColor: colors.surface,
    ...shadows.md,
  },
  avatarImage: {
    width: 96,
    height: 96,
    borderRadius: radii.pill,
  },
  cameraBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 30,
    height: 30,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.surface,
    ...shadows.sm,
  },
  name: {
    ...textStyles.h2,
    fontSize: 21,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  identityMeta: {
    ...textStyles.caption,
    color: colors.textSubtle,
    marginTop: 2,
    textAlign: 'center',
  },
  rolePill: {
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    borderRadius: radii.pill,
    marginTop: spacing.sm,
  },
  rolePillText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 12,
    lineHeight: 18,
    color: colors.primary,
  },
  heroError: {
    marginTop: spacing.md,
    marginBottom: 0,
  },
  groupHeading: {
    fontFamily: fontFamilies.laoBold,
    fontSize: 15,
    lineHeight: 22,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
    marginLeft: 2,
  },
  groupCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.lg,
    overflow: 'hidden',
    ...shadows.sm,
  },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: spacing.base,
    gap: spacing.md,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rowIconWrap: {
    width: 32,
    height: 32,
    borderRadius: radii.md,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTextWrap: {
    flex: 1,
  },
  rowTitle: {
    fontFamily: fontFamilies.laoMedium,
    fontSize: 15,
    lineHeight: 22,
    color: colors.textPrimary,
  },
  rowSubtitle: {
    ...textStyles.caption,
    fontSize: 12,
    color: colors.textSubtle,
  },
  rowBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  rowBadgeText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 11,
    lineHeight: 16,
  },
  rowRightText: {
    fontFamily: fontFamilies.laoMedium,
    fontSize: 13,
    color: colors.textSubtle,
  },
  logoutCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.dangerLight,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.danger,
    paddingVertical: 14,
  },
  logoutText: {
    fontFamily: fontFamilies.laoBold,
    fontSize: 15,
    lineHeight: 22,
    color: colors.danger,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.backdrop,
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    padding: spacing.lg,
    maxHeight: '88%',
    ...shadows.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.base,
  },
  modalTitle: {
    ...textStyles.h3,
    fontSize: 18,
    color: colors.textPrimary,
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: radii.pill,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  helperText: {
    ...textStyles.caption,
    fontSize: 13,
    lineHeight: 20,
    color: colors.textSecondary,
    marginBottom: spacing.md,
  },
  qrContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.base,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    marginBottom: spacing.md,
  },
  qrImage: {
    width: 180,
    height: 180,
  },
  secretBox: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.base,
  },
  secretLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: spacing.xs,
  },
  secretLabel: {
    ...textStyles.caption,
    color: colors.textSubtle,
  },
  secretKeyText: {
    fontFamily: fontFamilies.latinSemiBold,
    fontSize: 14,
    lineHeight: 22,
    color: colors.textPrimary,
    letterSpacing: 1,
  },
  totpInput: {
    fontFamily: fontFamilies.latinBold,
    fontSize: 20,
    letterSpacing: 6,
    textAlign: 'center',
  },
  actionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  flexBtn: {
    flex: 1,
  },
  errorBanner: {
    width: '100%',
    backgroundColor: colors.dangerLight,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radii.sm,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  errorBannerText: {
    ...textStyles.caption,
    fontSize: 13,
    lineHeight: 20,
    color: colors.danger,
  },
  successBanner: {
    width: '100%',
    backgroundColor: colors.successLight,
    borderWidth: 1,
    borderColor: colors.success,
    borderRadius: radii.sm,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  successBannerText: {
    ...textStyles.caption,
    fontSize: 13,
    lineHeight: 20,
    color: colors.success,
  },
});

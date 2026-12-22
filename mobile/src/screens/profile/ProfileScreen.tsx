import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Platform,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NavigationProp, ParamListBase } from '@react-navigation/native';
import * as DocumentPicker from 'expo-document-picker';
import {
  User,
  ShieldCheck,
  Mail,
  Building2,
  Camera,
  Lock,
  KeyRound,
  PenTool,
  Stamp,
  ChevronRight,
  Eye,
  EyeOff,
} from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { ProtectedImage } from '../../components/common/ProtectedImage';
import { authApi } from '../../services/api/auth.api';
import { extractApiErrorMessage } from '../../services/api/client';
import { showAlert, showConfirm } from '../../services/alertHelper';
import type { Setup2FAResponse } from '../../types/auth';
import { colors, fontFamilies, radii, spacing, textStyles } from '../../theme';

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_MIME = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
const ALLOWED_IMAGE_EXT = /\.(png|jpe?g|webp)$/i;

const ROLE_LABELS: Record<string, string> = {
  admin: 'ຜູ້ດູແລລະບົບ (Admin)',
  ceo: 'ຜູ້ບໍລິຫານ (CEO)',
  manager: 'ຫົວໜ້າພະແນກ (Manager)',
  editor: 'ຜູ້ຈັດການເນື້ອຫາ (Editor)',
  user: 'ພະນັກງານ',
};

const isValidImageAsset = (asset: DocumentPicker.DocumentPickerAsset): boolean => {
  if (asset.mimeType && ALLOWED_IMAGE_MIME.includes(asset.mimeType.toLowerCase())) {
    return true;
  }
  return Boolean(asset.name && ALLOWED_IMAGE_EXT.test(asset.name));
};

export const ProfileScreen = () => {
  const navigation = useNavigation<NavigationProp<ParamListBase>>();
  const { user, avatarVersion, refreshProfile, logout } = useAuth();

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

  // Navigate safely whether ProfileScreen is mounted inside ProfileTab or Profile drawer route
  const navigateToDrawerScreen = (screenName: 'PersonalSignatures' | 'OrganizationStamps') => {
    const parentNav = navigation.getParent<NavigationProp<ParamListBase>>();
    if (parentNav && parentNav.getState()?.routeNames?.includes(screenName)) {
      parentNav.navigate(screenName);
      return;
    }
    navigation.navigate(screenName);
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
      true
    );
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {/* Profile Header & Avatar */}
      <View style={styles.headerCard}>
        <View style={styles.avatarSection}>
          <ProtectedImage
            uri={user?.avatarUrl}
            refreshKey={avatarVersion}
            resizeMode="cover"
            style={styles.avatarImage}
            containerStyle={styles.avatarCircle}
            fallback={<User size={40} color={colors.primary} />}
          />
          <TouchableOpacity
            style={styles.avatarButton}
            onPress={handlePickAndUploadAvatar}
            disabled={uploadingAvatar}
            activeOpacity={0.75}
          >
            <Camera size={16} color={colors.primary} />
            <Text style={styles.avatarButtonText}>
              {uploadingAvatar ? 'ກຳລັງອັບໂຫຼດ...' : 'ປ່ຽນຮູບໂປຣໄຟລ໌'}
            </Text>
          </TouchableOpacity>
        </View>

        {Boolean(avatarError) && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{avatarError}</Text>
          </View>
        )}

        <Text style={styles.name}>{user?.fullName || user?.username || '-'}</Text>
        <View style={styles.rolePill}>
          <Text style={styles.rolePillText}>{roleLabel}</Text>
        </View>

        <View style={styles.metaList}>
          <View style={styles.metaRow}>
            <Mail size={16} color={colors.textSubtle} />
            <Text style={styles.metaText}>{user?.email || 'ບໍ່ໄດ້ລະບຸອີເມວ'}</Text>
          </View>
          <View style={styles.metaRow}>
            <Building2 size={16} color={colors.textSubtle} />
            <Text style={styles.metaText}>
              ພະແນກ: {user?.department || 'ບໍ່ໄດ້ສັງກັດພະແນກ'}
            </Text>
          </View>
        </View>
      </View>

      {/* Navigation Shortcuts */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>ລາຍເຊັນ ແລະ ຕາຈຳ</Text>

        <TouchableOpacity
          style={styles.shortcutRow}
          onPress={() => navigateToDrawerScreen('PersonalSignatures')}
          activeOpacity={0.7}
        >
          <View style={styles.shortcutLeft}>
            <View style={styles.shortcutIconWrap}>
              <PenTool size={18} color={colors.primary} />
            </View>
            <View style={styles.shortcutTextWrap}>
              <Text style={styles.shortcutTitle}>ລາຍເຊັນສ່ວນຕົວ</Text>
              <Text style={styles.shortcutSub}>ເພີ່ມ, ແກ້ໄຂ ແລະ ຕັ້ງຄ່າລາຍເຊັນຫຼັກ</Text>
            </View>
          </View>
          <ChevronRight size={18} color={colors.textMuted} />
        </TouchableOpacity>

        {isPrivilegedRole && (
          <>
            <View style={styles.divider} />
            <TouchableOpacity
              style={styles.shortcutRow}
              onPress={() => navigateToDrawerScreen('OrganizationStamps')}
              activeOpacity={0.7}
            >
              <View style={styles.shortcutLeft}>
                <View style={styles.shortcutIconWrap}>
                  <Stamp size={18} color={colors.primary} />
                </View>
                <View style={styles.shortcutTextWrap}>
                  <Text style={styles.shortcutTitle}>ຕາຈຳອົງກອນ ແລະ ພະແນກ</Text>
                  <Text style={styles.shortcutSub}>ຈັດການຕາຈຳສຳລັບ CEO / Admin</Text>
                </View>
              </View>
              <ChevronRight size={18} color={colors.textMuted} />
            </TouchableOpacity>
          </>
        )}
      </View>

      {/* Edit Profile Details */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>ແກ້ໄຂຂໍ້ມູນສ່ວນຕົວ</Text>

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

      {/* Change Password */}
      <View style={styles.card}>
        <View style={styles.sectionHeaderRow}>
          <Lock size={18} color={colors.primary} />
          <Text style={styles.sectionTitleNoMargin}>ປ່ຽນລະຫັດຜ່ານ</Text>
        </View>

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
          title="ປ່ຽນລະຫັດຜ່ານ"
          variant="secondary"
          onPress={handleChangePassword}
          loading={savingPassword}
        />
      </View>

      {/* 2FA Management */}
      <View style={styles.card}>
        <View style={styles.twoFaHeader}>
          <View style={styles.sectionHeaderRowNoMargin}>
            <ShieldCheck
              size={18}
              color={is2faEnabled ? colors.success : colors.warning}
            />
            <Text style={styles.sectionTitleNoMargin}>ຄວາມປອດໄພ 2FA</Text>
          </View>
          <View
            style={[
              styles.statusBadge,
              {
                backgroundColor: is2faEnabled
                  ? colors.successLight
                  : colors.warningLight,
              },
            ]}
          >
            <Text
              style={[
                styles.statusBadgeText,
                { color: is2faEnabled ? colors.success : colors.warning },
              ]}
            >
              {is2faEnabled ? 'ເປີດໃຊ້ງານ' : 'ຍັງບໍ່ໄດ້ເປີດ'}
            </Text>
          </View>
        </View>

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
                title="ຕັ້ງຄ່າ 2FA"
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
                onChangeText={(text) => setTotpCode(text.replace(/[^0-9]/g, ''))}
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
                  title="ຢືນຢັນເປີດໃຊ້ 2FA"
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
                <TouchableOpacity onPress={() => setShowDisablePwd((v) => !v)}>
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
              onChangeText={(text) => setDisableCode(text.replace(/[^0-9]/g, ''))}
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

      {/* Logout */}
      <Button
        title="ອອກຈາກລະບົບ"
        variant="danger"
        onPress={handleLogout}
        style={styles.logoutBtn}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.base,
    paddingBottom: spacing.xxl,
  },
  headerCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    alignItems: 'center',
    marginBottom: spacing.base,
  },
  avatarSection: {
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  avatarCircle: {
    width: 88,
    height: 88,
    borderRadius: radii.pill,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: colors.border,
  },
  avatarImage: {
    width: 88,
    height: 88,
    borderRadius: radii.pill,
  },
  avatarButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.primaryLight,
  },
  avatarButtonText: {
    fontFamily: fontFamilies.laoSemiBold,
    fontSize: 13,
    lineHeight: 20,
    color: colors.primary,
  },
  name: {
    ...textStyles.h2,
    color: colors.text,
    textAlign: 'center',
  },
  rolePill: {
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    marginTop: spacing.xs,
  },
  rolePillText: {
    fontFamily: fontFamilies.laoMedium,
    fontSize: 12,
    lineHeight: 18,
    color: colors.primaryDark,
  },
  metaList: {
    width: '100%',
    marginTop: spacing.base,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.sm,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  metaText: {
    ...textStyles.body,
    fontSize: 14,
    lineHeight: 22,
    color: colors.textSecondary,
    flex: 1,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.base,
    marginBottom: spacing.base,
  },
  sectionTitle: {
    ...textStyles.h3,
    color: colors.text,
    marginBottom: spacing.md,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  sectionHeaderRowNoMargin: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sectionTitleNoMargin: {
    ...textStyles.h3,
    color: colors.text,
  },
  shortcutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  shortcutLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flex: 1,
    marginRight: spacing.sm,
  },
  shortcutIconWrap: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shortcutTextWrap: {
    flex: 1,
  },
  shortcutTitle: {
    ...textStyles.bodySemiBold,
    color: colors.text,
  },
  shortcutSub: {
    ...textStyles.caption,
    color: colors.textSubtle,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.md,
  },
  twoFaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  statusBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  statusBadgeText: {
    ...textStyles.badge,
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
    color: colors.text,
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
  logoutBtn: {
    marginTop: spacing.xs,
  },
});

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import {
  DrawerContentScrollView,
  DrawerItemList,
  type DrawerContentComponentProps,
} from '@react-navigation/drawer';
import { LogOut, User as UserIcon } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { BrandLogo } from '../components/common/BrandLogo';
import { ProtectedImage } from '../components/common/ProtectedImage';
import { showConfirm } from '../services/alertHelper';
import { colors, fontFamilies, radii, spacing, textStyles } from '../theme';

const ROLE_LABELS: Record<string, string> = {
  admin: 'ຜູ້ດູແລລະບົບ (Admin)',
  ceo: 'ຜູ້ບໍລິຫານ (CEO)',
  manager: 'ຫົວໜ້າພະແນກ (Manager)',
  editor: 'ຜູ້ຈັດການເນື້ອຫາ (Editor)',
  user: 'ພະນັກງານ',
};

export const CustomDrawerContent: React.FC<DrawerContentComponentProps> = (props) => {
  const { user, avatarVersion, logout } = useAuth();

  const displayName = user?.fullName || user?.username || 'ຜູ້ໃຊ້ລະບົບ';
  const roleLabel = (user?.role && ROLE_LABELS[user.role]) || user?.role || 'ພະນັກງານ';
  const departmentLabel = user?.department ? `ພະແນກ: ${user.department}` : 'ບໍ່ໄດ້ສັງກັດພະແນກ';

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
    <View style={styles.container}>
      <DrawerContentScrollView
        {...props}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Brand & User Header */}
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <BrandLogo size={34} variant="filled" />
            <Text style={styles.brandText}>
              DMS <Text style={styles.brandAccent}>PRO</Text>
            </Text>
          </View>

          <View style={styles.userCard}>
            <ProtectedImage
              uri={user?.avatarUrl}
              refreshKey={avatarVersion}
              style={styles.avatarImage}
              containerStyle={styles.avatarContainer}
              resizeMode="cover"
              fallback={
                <View style={styles.avatarFallback}>
                  <UserIcon size={24} color={colors.primary} />
                </View>
              }
            />
            <View style={styles.userInfo}>
              <Text style={styles.userName} numberOfLines={1}>
                {displayName}
              </Text>
              <View style={styles.roleBadge}>
                <Text style={styles.roleText} numberOfLines={1}>
                  {roleLabel}
                </Text>
              </View>
              <Text style={styles.departmentText} numberOfLines={1}>
                {departmentLabel}
              </Text>
            </View>
          </View>
        </View>

        {/* Drawer Route Items */}
        <View style={styles.itemsWrap}>
          <DrawerItemList {...props} />
        </View>
      </DrawerContentScrollView>

      {/* Footer Logout Action */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={styles.logoutButton}
          onPress={handleLogout}
          activeOpacity={0.75}
        >
          <LogOut size={18} color={colors.danger} />
          <Text style={styles.logoutText}>ອອກຈາກລະບົບ</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  scrollContent: {
    paddingTop: 0,
    paddingBottom: spacing.base,
  },
  header: {
    paddingHorizontal: spacing.base,
    paddingTop: spacing.xl,
    paddingBottom: spacing.base,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.background,
    marginBottom: spacing.sm,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.base,
  },
  brandText: {
    fontFamily: fontFamilies.latinSemiBold,
    fontSize: 18,
    lineHeight: 24,
    color: colors.textPrimary,
    letterSpacing: 0.6,
  },
  brandAccent: {
    fontFamily: fontFamilies.latinBold,
    color: colors.primary,
  },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  avatarContainer: {
    width: 48,
    height: 48,
    borderRadius: radii.pill,
    overflow: 'hidden',
    backgroundColor: colors.primaryLight,
  },
  avatarImage: {
    width: 48,
    height: 48,
    borderRadius: radii.pill,
  },
  avatarFallback: {
    width: 48,
    height: 48,
    borderRadius: radii.pill,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    ...textStyles.bodySemiBold,
    color: colors.textPrimary,
  },
  roleBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.pill,
    marginTop: 2,
  },
  roleText: {
    ...textStyles.badge,
    color: colors.primary,
  },
  departmentText: {
    ...textStyles.caption,
    color: colors.textSubtle,
    marginTop: 2,
  },
  itemsWrap: {
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.xs,
  },
  footer: {
    padding: spacing.base,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.base,
    borderRadius: radii.md,
    backgroundColor: colors.dangerLight,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  logoutText: {
    ...textStyles.bodySemiBold,
    color: colors.danger,
  },
});

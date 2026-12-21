import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { User, ShieldCheck, Mail, Building2 } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/common/Button';
import { showConfirm } from '../../services/alertHelper';
import { colors } from '../../theme/colors';

const ROLE_LABELS: Record<string, string> = {
  admin: 'ຜູ້ດູແລລະບົບ (Admin)',
  ceo: 'ຜູ້ບໍລິຫານ (CEO)',
  manager: 'ຫົວໜ້າພະແນກ (Manager)',
  editor: 'ຜູ້ຈັດການເນື້ອຫາ (Editor)',
  user: 'ພະນັກງານ',
};

export const ProfileScreen = () => {
  const { user, logout } = useAuth();

  const handleLogout = () => {
    showConfirm('ອອກຈາກລະບົບ', 'ທ່ານແນ່ໃຈບໍ່ວ່າຕ້ອງການອອກຈາກລະບົບ?', 'ອອກຈາກລະບົບ', () => {
      void logout();
    }, true);
  };

  const roleLabel = (user?.role && ROLE_LABELS[user.role]) || user?.role || 'ພະນັກງານ';
  const is2faEnabled = Boolean(user?.is2faEnabled);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.avatar}>
          <User size={40} color={colors.primary} />
        </View>
        <Text style={styles.name}>{user?.fullName || user?.username || '-'}</Text>
        <Text style={styles.role}>{roleLabel}</Text>
      </View>

      <View style={styles.card}>
        <View style={styles.item}>
          <Mail size={18} color={colors.textMuted} />
          <Text style={styles.itemText}>{user?.email || 'ບໍ່ໄດ້ລະບຸອີເມວ'}</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.item}>
          <Building2 size={18} color={colors.textMuted} />
          <Text style={styles.itemText}>ພະແນກ: {user?.department || 'ບໍ່ໄດ້ສັງກັດພະແນກ'}</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.item}>
          <ShieldCheck size={18} color={is2faEnabled ? colors.success : colors.warning} />
          <Text style={styles.itemText}>
            ລະບົບຄວາມປອດໄພ 2FA: {is2faEnabled ? 'ເປີດໃຊ້ງານ' : 'ຍັງບໍ່ໄດ້ເປີດ'}
          </Text>
        </View>
      </View>

      <Button
        title="ອອກຈາກລະບົບ"
        variant="danger"
        onPress={handleLogout}
        style={styles.logoutBtn}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    backgroundColor: colors.background,
  },
  header: {
    alignItems: 'center',
    marginVertical: 24,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  name: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
  },
  role: {
    fontSize: 14,
    color: colors.textMuted,
    marginTop: 2,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    marginBottom: 24,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 6,
  },
  itemText: {
    fontSize: 14,
    color: colors.text,
    flex: 1,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 10,
  },
  logoutBtn: {
    marginTop: 'auto',
    marginBottom: 20,
  },
});

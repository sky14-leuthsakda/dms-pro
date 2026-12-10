import React from 'react';
import { View, Text, StyleSheet, Alert } from 'react-native';
import { User, LogOut, ShieldCheck, Mail } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/common/Button';
import { colors } from '../../theme/colors';

export const ProfileScreen = () => {
  const { user, logout } = useAuth();

  const handleLogout = () => {
    Alert.alert('ອອກຈາກລະບົບ', 'ທ່ານແນ່ໃຈບໍ່ວ່າຕ້ອງການອອກຈາກລະບົບ?', [
      { text: 'ຍົກເລີກ', style: 'cancel' },
      { text: 'ອອກຈາກລະບົບ', style: 'destructive', onPress: logout },
    ]);
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.avatar}>
          <User size={40} color={colors.primary} />
        </View>
        <Text style={styles.name}>{user?.fullName || user?.username || 'ຜູ້ໃຊ້ທົດສອບ'}</Text>
        <Text style={styles.role}>{user?.role || 'ພະນັກງານ'}</Text>
      </View>

      <View style={styles.card}>
        <View style={styles.item}>
          <Mail size={18} color={colors.textMuted} />
          <Text style={styles.itemText}>{user?.email || 'user@example.com'}</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.item}>
          <ShieldCheck size={18} color={colors.success} />
          <Text style={styles.itemText}>ລະບົບຄວາມປອດໄພ 2FA: ເປີດໃຊ້ງານ</Text>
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

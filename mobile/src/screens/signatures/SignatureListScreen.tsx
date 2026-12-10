import React from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { PenTool, Clock } from 'lucide-react-native';
import { colors } from '../../theme/colors';

export const SignatureListScreen = () => {
  const pendingItems = [
    {
      id: 1,
      title: 'ສັນຍາວ່າຈ້າງບໍລິການໄອທີ 2025',
      docNo: 'DOC-2025-002',
      requestedBy: 'ສົມຊາຍ ພອນສະຫວັນ',
      deadline: '15/12/2025',
    },
  ];

  return (
    <View style={styles.container}>
      <FlatList
        data={pendingItems}
        keyExtractor={(item) => item.id.toString()}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.header}>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.docNo}>{item.docNo}</Text>
            </View>
            <View style={styles.row}>
              <Clock size={15} color={colors.accent} />
              <Text style={styles.deadline}>ກຳນົດເຊັນ: {item.deadline}</Text>
            </View>
            <TouchableOpacity style={styles.signBtn} activeOpacity={0.8}>
              <PenTool size={16} color="#FFFFFF" />
              <Text style={styles.signBtnText}>ເຊັນເອກະສານ</Text>
            </TouchableOpacity>
          </View>
        )}
        contentContainerStyle={styles.list}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  list: {
    padding: 16,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 12,
  },
  header: {
    marginBottom: 8,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
  docNo: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 6,
  },
  deadline: {
    fontSize: 13,
    color: colors.accent,
    fontWeight: '500',
  },
  signBtn: {
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 8,
    gap: 8,
  },
  signBtnText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 14,
  },
});

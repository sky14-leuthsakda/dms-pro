import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { Button } from '../../components/common/Button';
import { colors } from '../../theme/colors';

export const DocumentDetailScreen = ({ route }: any) => {
  const { id } = route.params || { id: 1 };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.title}>ບົດບັນທຶກກອງປະຊຸມປະຈຳເດືອນ 12/2025</Text>
        <Text style={styles.docNumber}>ເລກທີ: DOC-2025-001</Text>

        <View style={styles.divider} />

        <View style={styles.row}>
          <Text style={styles.label}>ໝວດໝູ່:</Text>
          <Text style={styles.value}>ບົດບັນທຶກ</Text>
        </View>

        <View style={styles.row}>
          <Text style={styles.label}>ຂະໜາດ:</Text>
          <Text style={styles.value}>1.2 MB (PDF)</Text>
        </View>

        <View style={styles.row}>
          <Text style={styles.label}>ວັນທີສ້າງ:</Text>
          <Text style={styles.value}>01/12/2025</Text>
        </View>

        <View style={styles.row}>
          <Text style={styles.label}>ຜູ້ສ້າງ:</Text>
          <Text style={styles.value}>ຜູ້ດູແລລະບົບ</Text>
        </View>
      </View>

      <Button
        title="ເປີດອ່ານເອກະສານ (PDF)"
        onPress={() => {}}
        style={styles.actionButton}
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
    padding: 16,
  },
  card: {
    backgroundColor: colors.surface,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  docNumber: {
    fontSize: 13,
    color: colors.textMuted,
    marginTop: 4,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 14,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  label: {
    fontSize: 14,
    color: colors.textMuted,
  },
  value: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.text,
  },
  actionButton: {
    marginTop: 16,
  },
});

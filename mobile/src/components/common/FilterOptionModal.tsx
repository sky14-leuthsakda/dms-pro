import React from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Check, X } from 'lucide-react-native';
import { colors, fontFamilies, radii, shadows, spacing, textStyles } from '../../theme';

export interface FilterOptionItem {
  key: string | number;
  label: string;
}

export interface FilterOptionModalProps {
  visible: boolean;
  title: string;
  allLabel: string;
  options: FilterOptionItem[];
  selectedKey: string | number | null;
  onSelect: (key: string | number | null) => void;
  onClose: () => void;
}

/**
 * Reusable Bottom Sheet Selector modal for Document and Template list filters.
 */
export const FilterOptionModal: React.FC<FilterOptionModalProps> = ({
  visible,
  title,
  allLabel,
  options,
  selectedKey,
  onSelect,
  onClose,
}) => {
  const isAllSelected = selectedKey === null || selectedKey === '';

  const handlePick = (key: string | number | null) => {
    onSelect(key);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <TouchableOpacity
        style={styles.overlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={styles.sheet}
          onPress={() => {}}
        >
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={onClose}
              accessibilityLabel="ປິດ"
            >
              <X size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.list}
            showsVerticalScrollIndicator={false}
          >
            <TouchableOpacity
              style={[styles.optionRow, isAllSelected && styles.optionRowActive]}
              onPress={() => handlePick(null)}
              activeOpacity={0.75}
            >
              <Text
                style={[
                  styles.optionLabel,
                  isAllSelected && styles.optionLabelActive,
                ]}
              >
                {allLabel}
              </Text>
              {isAllSelected && <Check size={18} color={colors.primary} />}
            </TouchableOpacity>

            {options.map((item) => {
              const isSelected = selectedKey === item.key;
              return (
                <TouchableOpacity
                  key={String(item.key)}
                  style={[styles.optionRow, isSelected && styles.optionRowActive]}
                  onPress={() => handlePick(item.key)}
                  activeOpacity={0.75}
                >
                  <Text
                    style={[
                      styles.optionLabel,
                      isSelected && styles.optionLabelActive,
                    ]}
                  >
                    {item.label}
                  </Text>
                  {isSelected && <Check size={18} color={colors.primary} />}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.backdrop,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
    maxHeight: '65%',
    ...shadows.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  title: {
    ...textStyles.h3,
    fontSize: 17,
    color: colors.textPrimary,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: radii.pill,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    flexGrow: 0,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    marginBottom: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  optionRowActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  optionLabel: {
    fontFamily: fontFamilies.laoMedium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.textPrimary,
    flex: 1,
  },
  optionLabelActive: {
    fontFamily: fontFamilies.laoBold,
    color: colors.primary,
  },
});

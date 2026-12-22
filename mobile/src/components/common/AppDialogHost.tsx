import React, { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { AlertTriangle, Info } from 'lucide-react-native';
import {
  registerDialogPresenter,
  type DialogRequest,
} from '../../services/alertHelper';
import { colors, radii, spacing, textStyles } from '../../theme';
import { Button } from './Button';

/**
 * Global in-app Alert/Confirm modal host so confirmations (such as logout and delete)
 * work reliably across native platforms, standard web browsers, and sandboxed IDE previews.
 */
export const AppDialogHost: React.FC = () => {
  const [queue, setQueue] = useState<DialogRequest[]>([]);

  useEffect(() => {
    registerDialogPresenter((request) => {
      setQueue((prev) => [...prev, request]);
    });
    return () => {
      registerDialogPresenter(null);
    };
  }, []);

  const activeDialog = queue[0] ?? null;

  const dismissActive = useCallback((callback?: () => void) => {
    setQueue((prev) => prev.slice(1));
    callback?.();
  }, []);

  if (!activeDialog) {
    return null;
  }

  const isConfirm = activeDialog.kind === 'confirm';
  const isDestructive = Boolean(activeDialog.destructive);

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={() =>
        dismissActive(isConfirm ? undefined : activeDialog.onConfirm)
      }
    >
      <View style={styles.overlay}>
        <Pressable
          style={styles.backdrop}
          onPress={() =>
            dismissActive(isConfirm ? undefined : activeDialog.onConfirm)
          }
          accessibilityLabel="ປິດກ່ອງຂໍ້ຄວາມ"
        />
        <View style={styles.card}>
          <View
            style={[
              styles.iconBadge,
              {
                backgroundColor: isDestructive
                  ? colors.dangerLight
                  : colors.primaryLight,
              },
            ]}
          >
            {isDestructive ? (
              <AlertTriangle size={22} color={colors.danger} />
            ) : (
              <Info size={22} color={colors.primary} />
            )}
          </View>

          <Text style={styles.title}>{activeDialog.title}</Text>
          <Text style={styles.message}>{activeDialog.message}</Text>

          <View style={styles.actions}>
            {isConfirm && (
              <Button
                title={activeDialog.cancelText || 'ຍົກເລີກ'}
                variant="outline"
                onPress={() => dismissActive()}
                style={styles.actionButton}
              />
            )}
            <Button
              title={activeDialog.confirmText}
              variant={isDestructive ? 'danger' : 'primary'}
              onPress={() => dismissActive(activeDialog.onConfirm)}
              style={styles.actionButton}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.text,
    opacity: 0.45,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  title: {
    ...textStyles.h3,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  message: {
    ...textStyles.body,
    color: colors.textSecondary,
    marginBottom: spacing.lg,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  actionButton: {
    flex: 1,
  },
});

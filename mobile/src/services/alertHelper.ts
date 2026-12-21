import { Alert, Platform } from 'react-native';

interface WebDialogRuntime {
  alert?: (message?: string) => void;
  confirm?: (message?: string) => boolean;
}

export const showAlert = (title: string, message: string, onOk?: () => void): void => {
  if (Platform.OS === 'web') {
    const runtime = globalThis as unknown as WebDialogRuntime;
    runtime.alert?.(`${title}\n\n${message}`);
    onOk?.();
    return;
  }

  Alert.alert(title, message, onOk ? [{ text: 'ຕົກລົງ', onPress: onOk }] : undefined);
};

export const showConfirm = (
  title: string,
  message: string,
  confirmText: string,
  onConfirm: () => void,
  destructive = false
): void => {
  if (Platform.OS === 'web') {
    const runtime = globalThis as unknown as WebDialogRuntime;
    const accepted = runtime.confirm?.(`${title}\n\n${message}`);
    if (accepted) {
      onConfirm();
    }
    return;
  }

  Alert.alert(title, message, [
    { text: 'ຍົກເລີກ', style: 'cancel' },
    {
      text: confirmText,
      style: destructive ? 'destructive' : 'default',
      onPress: onConfirm,
    },
  ]);
};

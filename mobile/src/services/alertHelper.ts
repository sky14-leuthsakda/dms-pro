import { Alert, Platform } from 'react-native';

export type DialogIconType = 'info' | 'warning' | 'trash' | 'logout' | 'success';

export interface DialogRequest {
  kind: 'alert' | 'confirm';
  title: string;
  message: string;
  confirmText: string;
  cancelText?: string;
  destructive?: boolean;
  icon?: DialogIconType;
  onConfirm?: () => void;
}

type DialogPresenter = (request: DialogRequest) => void;

interface WebDialogRuntime {
  alert?: (message?: string) => void;
  confirm?: (message?: string) => boolean;
}

let activePresenter: DialogPresenter | null = null;

/** Register the mounted AppDialogHost presenter for in-app modal dialogs. */
export const registerDialogPresenter = (presenter: DialogPresenter | null): void => {
  activePresenter = presenter;
};

const resolveDefaultAlertIcon = (title: string): DialogIconType => {
  const normalized = title.trim();
  if (normalized.startsWith('ສຳເລັດ')) {
    return 'success';
  }
  if (
    normalized.includes('ຜິດພາດ') ||
    normalized.includes('ບໍ່ສຳເລັດ') ||
    normalized.includes('ແຈ້ງເຕືອນ') ||
    normalized.includes('ຂໍ້ມູນບໍ່ຖືກຕ້ອງ') ||
    normalized.includes('ບໍ່ອະນຸຍາດ')
  ) {
    return 'warning';
  }
  return 'info';
};

export const showAlert = (
  title: string,
  message: string,
  onOk?: () => void,
  icon?: DialogIconType
): void => {
  if (activePresenter) {
    activePresenter({
      kind: 'alert',
      title,
      message,
      confirmText: 'ຕົກລົງ',
      icon: icon ?? resolveDefaultAlertIcon(title),
      onConfirm: onOk,
    });
    return;
  }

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
  destructive = false,
  icon?: DialogIconType
): void => {
  if (activePresenter) {
    activePresenter({
      kind: 'confirm',
      title,
      message,
      confirmText,
      cancelText: 'ຍົກເລີກ',
      destructive,
      icon,
      onConfirm,
    });
    return;
  }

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

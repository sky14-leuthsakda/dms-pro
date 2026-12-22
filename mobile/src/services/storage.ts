import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type { AuthTokens } from '../types/auth';

const ACCESS_TOKEN_KEY = 'dms_auth_token';
const REFRESH_TOKEN_KEY = 'dms_refresh_token';
const USER_KEY = 'dms_auth_user';
const REMEMBERED_ACCOUNT_KEY = 'dms_remembered_account';

export interface RememberedAccount {
  identifier: string;
  fullName?: string;
  department?: string | null;
}

// ExpoSecureStore is native-only; keep web tokens in memory rather than insecure persistent web storage.
const webMemoryStore = new Map<string, string>();

const setItem = async (key: string, value: string): Promise<void> => {
  if (Platform.OS === 'web') {
    webMemoryStore.set(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
};

const getItem = async (key: string): Promise<string | null> => {
  if (Platform.OS === 'web') {
    return webMemoryStore.get(key) ?? null;
  }
  return await SecureStore.getItemAsync(key);
};

const deleteItem = async (key: string): Promise<void> => {
  if (Platform.OS === 'web') {
    webMemoryStore.delete(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
};

export const storage = {
  async saveTokens(tokens: AuthTokens): Promise<void> {
    await setItem(ACCESS_TOKEN_KEY, tokens.accessToken);
    await setItem(REFRESH_TOKEN_KEY, tokens.refreshToken);
  },

  async saveToken(token: string): Promise<void> {
    await setItem(ACCESS_TOKEN_KEY, token);
  },

  async getToken(): Promise<string | null> {
    return await getItem(ACCESS_TOKEN_KEY);
  },

  async getRefreshToken(): Promise<string | null> {
    return await getItem(REFRESH_TOKEN_KEY);
  },

  async removeToken(): Promise<void> {
    await deleteItem(ACCESS_TOKEN_KEY);
    await deleteItem(REFRESH_TOKEN_KEY);
  },

  async saveUser(user: object): Promise<void> {
    await setItem(USER_KEY, JSON.stringify(user));
  },

  async getUser<T>(): Promise<T | null> {
    const raw = await getItem(USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  },

  async saveRememberedAccount(account: RememberedAccount): Promise<void> {
    await setItem(REMEMBERED_ACCOUNT_KEY, JSON.stringify(account));
  },

  async getRememberedAccount(): Promise<RememberedAccount | null> {
    const raw = await getItem(REMEMBERED_ACCOUNT_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as RememberedAccount;
      return parsed?.identifier ? parsed : null;
    } catch {
      return null;
    }
  },

  async clearRememberedAccount(): Promise<void> {
    await deleteItem(REMEMBERED_ACCOUNT_KEY);
  },

  async clearAll(): Promise<void> {
    await deleteItem(ACCESS_TOKEN_KEY);
    await deleteItem(REFRESH_TOKEN_KEY);
    await deleteItem(USER_KEY);
  },
};

import { Platform } from 'react-native';
import Constants from 'expo-constants';

const getBaseUrl = (): string => {
  const configuredUrl = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
  if (configuredUrl) {
    return configuredUrl;
  }

  if (Platform.OS === 'web') {
    return 'http://localhost:8000/api/v1';
  }

  const hostUri = Constants.expoConfig?.hostUri;
  const hostIp = hostUri?.split(':')[0];
  return hostIp
    ? `http://${hostIp}:8000/api/v1`
    : 'http://localhost:8000/api/v1';
};

export const API_BASE_URL = getBaseUrl();

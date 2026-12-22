import axios, {
  create,
  isAxiosError,
  type AxiosError,
  type InternalAxiosRequestConfig,
} from 'axios';
import { API_BASE_URL } from '../../config/api';
import { storage } from '../storage';
import type { ApiErrorEnvelope, AuthTokens } from '../../types/auth';

interface RetriableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

type UnauthorizedListener = () => void;

let unauthorizedListener: UnauthorizedListener | null = null;
let refreshPromise: Promise<string | null> | null = null;

export const setUnauthorizedHandler = (handler: UnauthorizedListener | null): void => {
  unauthorizedListener = handler;
};

export const apiClient = create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

const refreshAccessToken = async (): Promise<string | null> => {
  const currentRefresh = await storage.getRefreshToken();
  if (!currentRefresh) {
    return null;
  }

  try {
    const response = await axios.post<AuthTokens>(
      `${API_BASE_URL}/auth/refresh/`,
      { refreshToken: currentRefresh },
      {
        timeout: 15000,
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
      }
    );
    const { accessToken, refreshToken } = response.data;
    if (!accessToken) {
      return null;
    }
    await storage.saveTokens({
      accessToken,
      refreshToken: refreshToken || currentRefresh,
    });
    return accessToken;
  } catch {
    return null;
  }
};

// Attach Bearer access token automatically and preserve multipart boundary on FormData requests
apiClient.interceptors.request.use(async (config) => {
  const token = await storage.getToken();
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    if (typeof config.headers?.delete === 'function') {
      config.headers.delete('Content-Type');
    } else if (config.headers) {
      delete config.headers['Content-Type'];
    }
  }

  return config;
});

// Attempt a single token refresh on 401 before clearing session
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetriableRequestConfig | undefined;
    const status = error.response?.status;
    const url = originalRequest?.url || '';
    const isAuthEndpoint =
      url.includes('/auth/login/') ||
      url.includes('/auth/2fa/verify/') ||
      url.includes('/auth/refresh/') ||
      url.includes('/auth/logout/');

    if (status === 401 && originalRequest && !originalRequest._retry && !isAuthEndpoint) {
      originalRequest._retry = true;
      if (!refreshPromise) {
        refreshPromise = refreshAccessToken().finally(() => {
          refreshPromise = null;
        });
      }
      const newAccessToken = await refreshPromise;
      if (newAccessToken) {
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return apiClient(originalRequest);
      }

      await storage.clearAll();
      unauthorizedListener?.();
    }

    return Promise.reject(error);
  }
);

/**
 * Extract a user-facing Lao/API error message from the backend error envelope.
 */
export const extractApiErrorMessage = (error: unknown, fallback: string): string => {
  if (!isAxiosError(error)) {
    return fallback;
  }

  if (!error.response) {
    return 'ບໍ່ສາມາດເຊື່ອມຕໍ່ຫາເຊີບເວີໄດ້ ກະລຸນາກວດສອບອິນເຕີເນັດ ຫຼື URL ຂອງ API';
  }

  const data = error.response.data as ApiErrorEnvelope | undefined;
  if (data?.error?.message) {
    const details = data.error.details;
    if (details && typeof details === 'object') {
      const remaining = details.attemptsRemaining;
      if (typeof remaining === 'number') {
        return `${data.error.message} (ເຫຼືອໂອກາດອີກ ${remaining} ຄັ້ງ)`;
      }
      const firstDetail = Object.values(details).find((v) =>
        typeof v === 'string' || (Array.isArray(v) && typeof v[0] === 'string')
      );
      if (typeof firstDetail === 'string' && firstDetail !== data.error.message) {
        return `${data.error.message}: ${firstDetail}`;
      }
      if (Array.isArray(firstDetail) && typeof firstDetail[0] === 'string') {
        return firstDetail[0];
      }
    }
    return data.error.message;
  }

  if (typeof data?.detail === 'string' && data.detail.trim()) {
    return data.detail;
  }

  return fallback;
};

import { apiClient } from './client';
import type { LoginResponse, User } from '../../types/auth';

export const authApi = {
  async login(identifier: string, password: string): Promise<LoginResponse> {
    const response = await apiClient.post<LoginResponse>('/auth/login/', {
      username: identifier,
      password,
    });
    return response.data;
  },

  async verify2fa(tempToken: string, code: string): Promise<LoginResponse> {
    const response = await apiClient.post<LoginResponse>('/auth/2fa/verify/', {
      tempToken,
      code,
    });
    return response.data;
  },

  async getMe(): Promise<User> {
    const response = await apiClient.get<User>('/auth/me/');
    return response.data;
  },

  async logout(refreshToken?: string | null): Promise<void> {
    try {
      await apiClient.post('/auth/logout/', refreshToken ? { refreshToken } : {});
    } catch {
      // Allow local sign-out even if network or token revocation fails
    }
  },
};

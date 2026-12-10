import { apiClient } from './client';
import { User, LoginResponse } from '../../types/auth';

export const authApi = {
  async login(username: string, password: string):Promise<LoginResponse> {
    const response = await apiClient.post<LoginResponse>('/auth/login/', {
      username,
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

  async logout(): Promise<void> {
    try {
      await apiClient.post('/auth/logout/');
    } catch {
      // ຍອມຮັບຖ້າ network ຫຼຸດ
    }
  },
};

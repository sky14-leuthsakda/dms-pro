import { apiClient } from './client';
import type {
  ChangePasswordPayload,
  Confirm2FAResponse,
  Disable2FAPayload,
  LoginResponse,
  PasswordResetConfirmPayload,
  PasswordResetRequestPayload,
  Setup2FAResponse,
  SuccessMessageResponse,
  UpdateProfilePayload,
  User,
} from '../../types/auth';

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

  async updateMe(payload: UpdateProfilePayload): Promise<User> {
    const response = await apiClient.patch<User>('/auth/me/', payload);
    return response.data;
  },

  async uploadAvatar(formData: FormData): Promise<User> {
    const response = await apiClient.post<User>('/auth/me/avatar/', formData);
    return response.data;
  },

  async changePassword(payload: ChangePasswordPayload): Promise<SuccessMessageResponse> {
    const response = await apiClient.post<SuccessMessageResponse>('/auth/change-password/', payload);
    return response.data;
  },

  async requestPasswordReset(
    payload: PasswordResetRequestPayload
  ): Promise<SuccessMessageResponse> {
    const response = await apiClient.post<SuccessMessageResponse>('/auth/password-reset/', payload);
    return response.data;
  },

  async confirmPasswordReset(
    payload: PasswordResetConfirmPayload
  ): Promise<SuccessMessageResponse> {
    const response = await apiClient.post<SuccessMessageResponse>(
      '/auth/password-reset/confirm/',
      payload
    );
    return response.data;
  },

  async get2faSetup(): Promise<Setup2FAResponse> {
    const response = await apiClient.get<Setup2FAResponse>('/auth/2fa/setup/');
    return response.data;
  },

  async confirm2faSetup(code: string): Promise<Confirm2FAResponse> {
    const response = await apiClient.post<Confirm2FAResponse>('/auth/2fa/setup/', { code });
    return response.data;
  },

  async disable2fa(payload: Disable2FAPayload): Promise<Confirm2FAResponse> {
    const response = await apiClient.post<Confirm2FAResponse>('/auth/2fa/disable/', payload);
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

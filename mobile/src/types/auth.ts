export interface User {
  id: number;
  username: string;
  email: string;
  firstName?: string;
  lastName?: string;
  fullName?: string;
  department?: string | null;
  role?: 'admin' | 'ceo' | 'manager' | 'editor' | 'user' | string;
  is2faEnabled?: boolean;
  avatarUrl?: string | null;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface LoginResponse {
  require2fa: boolean;
  tempToken?: string;
  user: User | null;
  tokens: AuthTokens | null;
}

export interface ApiErrorEnvelope {
  error?: {
    code?: string;
    message?: string;
    details?: Record<string, unknown>;
  };
  detail?: string;
}

export interface UpdateProfilePayload {
  firstName?: string;
  lastName?: string;
  email?: string;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
  confirmPassword?: string;
}

export interface PasswordResetRequestPayload {
  email: string;
}

export interface PasswordResetConfirmPayload {
  uid: string;
  token: string;
  newPassword: string;
  confirmPassword?: string;
}

export interface Setup2FAResponse {
  isEnabled: boolean;
  secretKey: string | null;
  otpauthUri: string | null;
  qrCodeBase64: string | null;
}

export interface Confirm2FAResponse {
  isEnabled: boolean;
  success: boolean;
}

export interface Disable2FAPayload {
  password: string;
  code?: string;
}

export interface SuccessMessageResponse {
  success: boolean;
  message: string;
}

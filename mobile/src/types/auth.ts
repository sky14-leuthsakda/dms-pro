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

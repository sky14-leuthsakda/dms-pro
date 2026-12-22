import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { isAxiosError } from 'axios';
import type { LoginResponse, User } from '../types/auth';
import { storage } from '../services/storage';
import { authApi } from '../services/api/auth.api';
import { setUnauthorizedHandler } from '../services/api/client';

interface AuthContextType {
  user: User | null;
  avatarVersion: number;
  isLoading: boolean;
  login: (identifier: string, password: string) => Promise<LoginResponse>;
  verify2fa: (tempToken: string, code: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [avatarVersion, setAvatarVersion] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      setAvatarVersion(0);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    const restoreSession = async () => {
      try {
        const token = await storage.getToken();
        if (token) {
          const profile = await authApi.getMe();
          await storage.saveUser(profile);
          setUser(profile);
        }
      } catch (err) {
        if (
          isAxiosError(err) &&
          (err.response?.status === 401 || err.response?.status === 403)
        ) {
          await storage.clearAll();
        } else {
          const cachedUser = await storage.getUser<User>();
          if (cachedUser) {
            setUser(cachedUser);
          }
        }
      } finally {
        setIsLoading(false);
      }
    };

    restoreSession();
  }, []);

  const persistAuthSuccess = useCallback(async (res: LoginResponse) => {
    if (!res.tokens || !res.user) {
      throw new Error('Invalid authentication response.');
    }
    await storage.saveTokens(res.tokens);
    await storage.saveUser(res.user);
    setUser(res.user);
    setAvatarVersion((v) => v + 1);
  }, []);

  const login = useCallback(
    async (identifier: string, password: string): Promise<LoginResponse> => {
      const res = await authApi.login(identifier, password);
      if (!res.require2fa) {
        await persistAuthSuccess(res);
      }
      return res;
    },
    [persistAuthSuccess]
  );

  const verify2fa = useCallback(
    async (tempToken: string, code: string): Promise<void> => {
      const res = await authApi.verify2fa(tempToken, code);
      await persistAuthSuccess(res);
    },
    [persistAuthSuccess]
  );

  const refreshProfile = useCallback(async (): Promise<void> => {
    const profile = await authApi.getMe();
    await storage.saveUser(profile);
    setUser(profile);
    setAvatarVersion((v) => v + 1);
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    const refreshToken = await storage.getRefreshToken();
    await authApi.logout(refreshToken);
    await storage.clearAll();
    setUser(null);
    setAvatarVersion(0);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, avatarVersion, isLoading, login, verify2fa, refreshProfile, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

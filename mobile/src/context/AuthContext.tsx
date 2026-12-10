import React, { createContext, useContext, useState, useEffect } from 'react';
import { User } from '../types/auth';
import { storage } from '../services/storage';
import { authApi } from '../services/api/auth.api';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // ກວດສອບ Token ຕອນເປີດແອັບຂຶ້ນມາ
    const restoreSession = async () => {
      try {
        const token = await storage.getToken();
        if (token) {
          const profile = await authApi.getMe();
          setUser(profile);
        }
      } catch {
        await storage.clearAll();
      } finally {
        setIsLoading(false);
      }
    };

    restoreSession();
  }, []);

  const login = async (username: string, password: string): Promise<boolean> => {
    try {
      const res = await authApi.login(username, password);
      await storage.saveToken(res.tokens.accessToken);
      await storage.saveUser(res.user);
      setUser(res.user);
      return true;
    } catch (err) {
      throw err;
    }
  };

  const logout = async () => {
    await authApi.logout();
    await storage.clearAll();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

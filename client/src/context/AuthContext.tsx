import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { login as apiLogin, logout as apiLogout, getCurrentUser, getAuthToken, setAuthToken } from '@/lib/api';

interface User {
  id: string;
  email: string;
  fullName: string;
  roleName: string;
  isSuperUser: boolean;
}

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  error: string | null;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Check for existing session on mount
  useEffect(() => {
    const checkAuth = async () => {
      const token = getAuthToken();
      if (token) {
        try {
          const response = await getCurrentUser();
          if (response.success && response.data) {
            // Map snake_case API response to camelCase
            const apiUser = response.data;
            setUser({
              id: apiUser.id,
              email: apiUser.email,
              fullName: apiUser.full_name,
              roleName: apiUser.role_name,
              isSuperUser: apiUser.is_super_user,
            });
          } else {
            setAuthToken(null);
          }
        } catch (err) {
          console.error('Auth check failed:', err);
          setAuthToken(null);
        }
      }
      setIsLoading(false);
    };

    checkAuth();
  }, []);

  const login = async (email: string, password: string) => {
    setError(null);
    setIsLoading(true);
    try {
      const response = await apiLogin(email, password);
      if (response.success && response.data) {
        // Map snake_case API response to camelCase
        const apiUser = response.data.user;
        setUser({
          id: apiUser.id,
          email: apiUser.email,
          fullName: apiUser.full_name,
          roleName: apiUser.role_name,
          isSuperUser: apiUser.is_super_user,
        });
      } else {
        throw new Error('Login failed');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Login failed';
      setError(message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    try {
      await apiLogout();
    } catch (err) {
      // Ignore logout errors
    } finally {
      setUser(null);
      setAuthToken(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: !!user,
        login,
        logout,
        error,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

/**
 * Service d'authentification PostgreSQL pour le frontend
 * Remplace Supabase Auth
 */

import { useCallback } from 'react';

const API_URL = import.meta.env.VITE_API_URL || import.meta.env.REACT_APP_API_URL || '';

export interface User {
  id: string;
  email: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

/**
 * Service d'authentification
 */
export const authService = {
  /**
   * Inscription
   */
  async signup(email: string, password: string, displayName?: string): Promise<AuthResponse> {
    const response = await fetch(`${API_URL}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, displayName }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Signup failed');
    }

    const data: AuthResponse = await response.json();
    localStorage.setItem('session_token', data.token);
    return data;
  },

  /**
   * Connexion
   */
  async signin(email: string, password: string): Promise<AuthResponse> {
    const response = await fetch(`${API_URL}/api/auth/signin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Signin failed');
    }

    const data: AuthResponse = await response.json();
    localStorage.setItem('session_token', data.token);
    return data;
  },

  /**
   * Déconnexion
   */
  signout(): void {
    localStorage.removeItem('session_token');
  },

  /**
   * Récupérer le token stocké
   */
  getToken(): string | null {
    return localStorage.getItem('session_token');
  },

  /**
   * Renouveller le token
   */
  async refreshToken(): Promise<{ token: string }> {
    const token = this.getToken();
    if (!token) throw new Error('No token');

    const response = await fetch(`${API_URL}/api/auth/refresh`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      throw new Error('Token refresh failed');
    }

    const data = await response.json();
    localStorage.setItem('session_token', data.token);
    return data;
  },

  /**
   * Mettre à jour le mot de passe de l'utilisateur connecté
   */
  async updatePassword(newPassword: string): Promise<void> {
    const token = this.getToken();
    if (!token) throw new Error('No token');

    const response = await fetch(`${API_URL}/api/auth/update-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body: JSON.stringify({ password: newPassword }),
    });

    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error || 'Password update failed');
    }
  },
};

/**
 * Hook pour l'authentification
 */
export function usePostgresAuth() {
  const signup = useCallback(
    async (email: string, password: string) => {
      return authService.signup(email, password);
    },
    []
  );

  const signin = useCallback(
    async (email: string, password: string) => {
      return authService.signin(email, password);
    },
    []
  );

  const signout = useCallback(() => {
    authService.signout();
  }, []);

  return { signup, signin, signout };
}

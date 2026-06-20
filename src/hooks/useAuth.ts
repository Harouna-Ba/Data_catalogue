import { useEffect, useState } from "react";
import { authService } from "@/integrations/postgresql/auth";
import pgClient from "@/integrations/postgresql/client";

function decodeJwt(token: string | null) {
  if (!token) return null;
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const payload = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(
      atob(payload)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function isTokenExpired(payload: any) {
  if (!payload?.exp || typeof payload.exp !== "number") return false;
  return payload.exp * 1000 < Date.now();
}

export function useAuth() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = authService.getToken();
    if (!t) {
      setToken(null);
      setLoading(false);
      setUser(null);
      return;
    }

    const payload = decodeJwt(t);
    const userId = payload?.id || payload?.sub;

    if (!payload || !userId || isTokenExpired(payload)) {
      authService.signout();
      setToken(null);
      setUser(null);
      setLoading(false);
      return;
    }

    setToken(t);

    (async () => {
      try {
        const res = await pgClient.getProfile(userId);
        const profile = res?.rows?.[0] ?? { id: userId, email: payload?.email };
        setUser({ id: userId, email: payload?.email, profile });
      } catch {
        setUser({ id: userId, email: payload?.email });
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const signOut = async () => {
    authService.signout();
    setToken(null);
    setUser(null);
  };

  return { session: token, user, loading, signOut };
}

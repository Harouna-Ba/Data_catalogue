import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { sanitizeRedirectPath } from "@/lib/utils";

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  const safeRedirect = sanitizeRedirectPath(`${location.pathname}${location.search}`);

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center">Chargement...</div>;
  }

  if (!user) {
    return <Navigate to={`/auth?from=${encodeURIComponent(safeRedirect)}`} replace />;
  }

  return <>{children}</>;
}

import { useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { applyTheme } from "@/hooks/useTheme";
import { secureFetch } from "@/lib/api";

const API_URL = import.meta.env.VITE_API_URL || import.meta.env.REACT_APP_API_URL || '';

/**
 * Composant qui charge et applique le thème de l'utilisateur au démarrage
 */
export default function ThemeLoader() {
  const { user } = useAuth();

  useEffect(() => {
    // Thème par défaut : clair / blanc du projet.
    const defaultTheme: "light" | "dark" | "system" = "light";
    
    if (!user) {
      applyTheme(defaultTheme);
      return;
    }

    // Charger les préférences du profil utilisateur via secureFetch (auth)
    (async () => {
      try {
        const res = await secureFetch(`${API_URL}/api/profiles/${user.id}`);
        if (!res.ok) throw new Error('Failed to fetch profile');
        const data = await res.json();
        if (data?.preferences?.theme) {
          applyTheme(data.preferences.theme as "light" | "dark" | "system");
        } else {
          applyTheme(defaultTheme);
        }
      } catch (error) {
        console.error("Erreur lors du chargement du thème:", error);
        applyTheme(defaultTheme);
      }
    })();
  }, [user]);

  // Ce composant ne rend rien, c'est un effet de chargement
  return null;
}

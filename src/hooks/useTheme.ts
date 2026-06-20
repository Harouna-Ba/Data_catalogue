import { useEffect } from "react";

type ThemeType = "light" | "dark" | "system";

/**
 * Applique le thème au document HTML
 */
function applyTheme(theme: ThemeType) {
  const htmlElement = document.documentElement;
  
  if (theme === "system") {
    // Utiliser la préférence système
    const isDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    if (isDark) {
      htmlElement.classList.add("dark");
    } else {
      htmlElement.classList.remove("dark");
    }
  } else if (theme === "dark") {
    htmlElement.classList.add("dark");
  } else {
    htmlElement.classList.remove("dark");
  }
}

/**
 * Hook pour gérer le thème de l'application
 * Applique le thème au DOM et le maintient en sync
 */
export function useThemeApplication(theme: ThemeType) {
  useEffect(() => {
    applyTheme(theme);
    
    // Si le thème est "system", écouter les changements du système
    if (theme === "system") {
      const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
      const handleChange = () => {
        applyTheme("system");
      };
      
      mediaQuery.addEventListener("change", handleChange);
      return () => mediaQuery.removeEventListener("change", handleChange);
    }
  }, [theme]);
}

export { applyTheme };

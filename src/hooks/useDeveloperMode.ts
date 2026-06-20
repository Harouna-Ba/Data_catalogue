import { useState, useEffect } from "react";

const DEVELOPER_MODE_KEY = "app_developer_mode";

export function useDeveloperMode() {
  const [developerMode, setDeveloperModeState] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    const stored = localStorage.getItem(DEVELOPER_MODE_KEY);
    return stored ? JSON.parse(stored) : false;
  });

  const setDeveloperMode = (value: boolean) => {
    setDeveloperModeState(value);
    localStorage.setItem(DEVELOPER_MODE_KEY, JSON.stringify(value));
  };

  const toggleDeveloperMode = () => {
    setDeveloperMode(!developerMode);
  };

  return { developerMode, setDeveloperMode, toggleDeveloperMode };
}

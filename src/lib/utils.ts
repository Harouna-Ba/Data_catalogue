import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

const ALLOWED_APP_PATHS = new Set([
  "/",
  "/dashboard",
  "/profile",
  "/upload",
  "/sql-editor",
  "/kpi",
  "/catalog",
  "/data-manip",
  "/pipelines",
  "/bi-studio",
  "/ai-tools",
  "/analytics",
  "/use-cases",
  "/activity",
  "/reset-password",
  "/auth",
]);

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function sanitizeRedirectPath(rawPath: string | null | undefined): string {
  const defaultPath = "/dashboard";
  if (!rawPath || typeof rawPath !== "string") {
    return defaultPath;
  }

  try {
    const url = new URL(rawPath, window.location.origin);
    if (url.origin !== window.location.origin) {
      return defaultPath;
    }

    const path = url.pathname;
    if (!ALLOWED_APP_PATHS.has(path)) {
      return defaultPath;
    }

    return path + (url.search || "");
  } catch {
    return defaultPath;
  }
}

const API_TOKEN_KEY = "session_token";
const CSRF_COOKIE_NAME = "csrf_token";

function getToken(): string | null {
  return localStorage.getItem(API_TOKEN_KEY);
}

function getCsrfToken(): string | null {
  if (typeof document === "undefined") return null;
  const cookie = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith(`${CSRF_COOKIE_NAME}=`));
  return cookie?.split("=")[1] ?? null;
}

function buildHeaders(initHeaders: HeadersInit = {}, method = "GET") {
  const headers = new Headers(initHeaders);
  const token = getToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }

  const upperMethod = method.toUpperCase();
  if (upperMethod !== "GET" && upperMethod !== "HEAD") {
    if (!headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    const csrfToken = getCsrfToken();
    if (csrfToken) {
      headers.set("X-CSRF-Token", csrfToken);
    }
  }

  return headers;
}

export async function secureFetch(input: RequestInfo, init: RequestInit = {}): Promise<Response> {
  const method = init.method ?? "GET";
  const headers = buildHeaders(init.headers, method);
  return fetch(input, {
    credentials: "same-origin",
    ...init,
    headers,
  });
}

export async function secureJson<T = any>(input: RequestInfo, init: RequestInit = {}): Promise<T> {
  const response = await secureFetch(input, init);
  const text = await response.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    if (!response.ok) {
      throw new Error(`API request failed: ${response.status} ${response.statusText}`);
    }
    return text as unknown as T;
  }

  if (!response.ok) {
    const message = data?.error || data?.message || response.statusText;
    throw new Error(`API request failed: ${response.status} ${message}`);
  }

  return data as T;
}

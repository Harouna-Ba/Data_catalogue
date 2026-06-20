// Local secrets vault for external DB connections.
// Stored in localStorage. Passwords are scrambled (XOR + base64) — not strong
// crypto, but avoids plain-text storage. For real production use, move secrets
// server-side. The vault also encodes per-role permissions (read/write).

export type DbEngine = "mysql" | "postgres";
export type AppRole = "admin" | "editor" | "viewer";

export interface DbCredential {
  id: string;
  name: string;
  engine: DbEngine;
  host: string;
  port: string;
  database: string;
  user: string;
  passwordEnc: string; // scrambled
  ssl: boolean;
  rolesRead: AppRole[];   // who can use this credential to read
  rolesWrite: AppRole[];  // who can use it for write/destructive
  createdAt: string;
  rotatedAt?: string;
  lastTestedAt?: string;
  lastPermissionsCheck?: { at: string; summary: string; ok: boolean } | null;
}

const VAULT_KEY = "app_db_vault_v1";
const ROLE_KEY = "app_current_role_v1";
const SCRAMBLE_KEY = "app-pipeline-vault-v1";

function xor(input: string, key: string): string {
  let out = "";
  for (let i = 0; i < input.length; i++) {
    out += String.fromCharCode(input.charCodeAt(i) ^ key.charCodeAt(i % key.length));
  }
  return out;
}

export function encodePassword(raw: string): string {
  if (!raw) return "";
  try { return btoa(unescape(encodeURIComponent(xor(raw, SCRAMBLE_KEY)))); } catch { return ""; }
}
export function decodePassword(enc: string): string {
  if (!enc) return "";
  try { return xor(decodeURIComponent(escape(atob(enc))), SCRAMBLE_KEY); } catch { return ""; }
}

export function getVault(): DbCredential[] {
  try {
    const raw = localStorage.getItem(VAULT_KEY);
    return raw ? (JSON.parse(raw) as DbCredential[]) : [];
  } catch { return []; }
}
export function saveVault(creds: DbCredential[]) {
  localStorage.setItem(VAULT_KEY, JSON.stringify(creds));
  window.dispatchEvent(new Event("vault:changed"));
}
export function upsertCredential(c: DbCredential) {
  const all = getVault();
  const idx = all.findIndex(x => x.id === c.id);
  if (idx >= 0) all[idx] = c; else all.push(c);
  saveVault(all);
}
export function deleteCredential(id: string) {
  saveVault(getVault().filter(c => c.id !== id));
}
export function getCredential(id: string | undefined | null): DbCredential | null {
  if (!id) return null;
  return getVault().find(c => c.id === id) || null;
}

export function getCurrentRole(): AppRole {
  try { return (localStorage.getItem(ROLE_KEY) as AppRole) || "admin"; } catch { return "admin"; }
}
export function setCurrentRole(role: AppRole) {
  localStorage.setItem(ROLE_KEY, role);
  window.dispatchEvent(new Event("vault:changed"));
}

export function canRead(c: DbCredential, role: AppRole): boolean {
  return c.rolesRead.includes(role);
}
export function canWrite(c: DbCredential, role: AppRole): boolean {
  return c.rolesWrite.includes(role);
}

export function newCredential(partial: Partial<DbCredential> = {}): DbCredential {
  return {
    id: crypto.randomUUID(),
    name: partial.name || "Nouvelle connexion",
    engine: partial.engine || "postgres",
    host: partial.host || "",
    port: partial.port || (partial.engine === "mysql" ? "3306" : "5432"),
    database: partial.database || "",
    user: partial.user || "",
    passwordEnc: partial.passwordEnc || "",
    ssl: partial.ssl ?? false,
    rolesRead: partial.rolesRead || ["admin", "editor", "viewer"],
    rolesWrite: partial.rolesWrite || ["admin"],
    createdAt: new Date().toISOString(),
    rotatedAt: partial.rotatedAt,
  };
}

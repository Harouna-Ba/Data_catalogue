import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { invokeDbProxy } from "@/integrations/postgresql/functions";
import {
  AppRole, DbCredential, DbEngine, canRead, canWrite, decodePassword,
  deleteCredential, encodePassword, getCurrentRole, getVault, newCredential,
  setCurrentRole, upsertCredential,
} from "@/lib/credentialsVault";
import { cn } from "@/lib/utils";
import { Loader2, KeyRound, Shield, Trash2, Plus, RefreshCw, Lock, ShieldCheck, ShieldAlert, CheckCircle2, XCircle } from "lucide-react";

interface Props {
  selectedId?: string;
  engine: DbEngine;
  onSelect: (cred: DbCredential | null) => void;
}

const ROLES: AppRole[] = ["admin", "editor", "viewer"];

export default function CredentialsManager({ selectedId, engine, onSelect }: Props) {
  const [vault, setVault] = useState<DbCredential[]>(getVault());
  const [role, setRole] = useState<AppRole>(getCurrentRole());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<DbCredential | null>(null);
  const [showRotate, setShowRotate] = useState<string | null>(null);
  const [newPwd, setNewPwd] = useState("");
  const [testing, setTesting] = useState<string | null>(null);
  const [permTesting, setPermTesting] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => { setVault(getVault()); setRole(getCurrentRole()); };
    window.addEventListener("vault:changed", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("vault:changed", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const filtered = vault.filter(c => c.engine === engine);

  const startNew = () => {
    const c = newCredential({ engine, port: engine === "mysql" ? "3306" : "5432" });
    setDraft(c);
    setEditingId(c.id);
  };

  const saveDraft = () => {
    if (!draft) return;
    if (!draft.name.trim() || !draft.host.trim() || !draft.user.trim()) {
      toast({ title: "Champs requis manquants", variant: "destructive" });
      return;
    }
    upsertCredential(draft);
    toast({ title: "Connexion enregistrée", description: draft.name });
    setEditingId(null);
    setDraft(null);
  };

  const removeCred = (id: string) => {
    if (!confirm("Supprimer cette connexion du coffre ?")) return;
    deleteCredential(id);
    if (selectedId === id) onSelect(null);
  };

  const rotate = (cred: DbCredential) => {
    if (!newPwd) return;
    const updated: DbCredential = {
      ...cred,
      passwordEnc: encodePassword(newPwd),
      rotatedAt: new Date().toISOString(),
    };
    upsertCredential(updated);
    setShowRotate(null);
    setNewPwd("");
    toast({ title: "Mot de passe rotaté", description: cred.name });
  };

  const testConnection = async (cred: DbCredential) => {
    if (!canRead(cred, role)) {
      toast({ title: "Permission refusée", description: `Le rôle "${role}" n'a pas le droit de lire cette connexion.`, variant: "destructive" });
      return;
    }
    setTesting(cred.id);
    try {
      const result = await invokeDbProxy({
        engine: cred.engine,
        host: cred.host,
        port: cred.port,
        database: cred.database,
        user: cred.user,
        password: decodePassword(cred.passwordEnc),
        ssl: cred.ssl,
        query: "SELECT 1 AS ok",
        limit: 1,
      });
      if (result.error) throw new Error(result.error);
      upsertCredential({ ...cred, lastTestedAt: new Date().toISOString() });
      toast({ title: "Connexion réussie", description: `${cred.engine.toUpperCase()} ${cred.host}` });
    } catch (e: any) {
      toast({ title: "Échec de connexion", description: e.message || String(e), variant: "destructive" });
    } finally {
      setTesting(null);
    }
  };

  const testPermissions = async (cred: DbCredential) => {
    if (!canRead(cred, role)) {
      toast({ title: "Permission refusée", description: `Le rôle "${role}" n'a pas le droit de tester cette connexion.`, variant: "destructive" });
      return;
    }
    setPermTesting(cred.id);
    try {
      const result = await invokeDbProxy({
        engine: cred.engine,
        host: cred.host,
        port: cred.port,
        database: cred.database,
        user: cred.user,
        password: decodePassword(cred.passwordEnc),
        ssl: cred.ssl,
        mode: "permissions",
      });
      if (result.error) throw new Error(result.error);
      const rows = result.data?.rows || [];
      const summary = rows.slice(0, 20).map((r: any) => Object.values(r).join(" · ")).join("\n");
      const ok = rows.length > 0;
      upsertCredential({ ...cred, lastPermissionsCheck: { at: new Date().toISOString(), summary, ok } });
      toast({
        title: ok ? "✓ Droits récupérés" : "Aucun droit retourné",
        description: summary.slice(0, 200) || "—",
      });
    } catch (e: any) {
      upsertCredential({ ...cred, lastPermissionsCheck: { at: new Date().toISOString(), summary: e.message || String(e), ok: false } });
      toast({ title: "Échec test des droits", description: e.message || String(e), variant: "destructive" });
    } finally {
      setPermTesting(null);
    }
  };

  return (
    <div className="space-y-2">
      {/* Role selector */}
      <div className="flex items-center justify-between gap-2 p-2 rounded border border-border bg-muted/30">
        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Shield className="w-3 h-3" />
          Mon rôle :
        </div>
        <select
          value={role}
          onChange={(e) => { setCurrentRole(e.target.value as AppRole); setRole(e.target.value as AppRole); }}
          className="text-[11px] bg-card border border-border rounded px-2 py-0.5 text-foreground"
        >
          {ROLES.map(r => <option key={r} value={r}>{r}</option>)}
        </select>
      </div>

      {filtered.length === 0 && !editingId && (
        <p className="text-[11px] text-muted-foreground italic">Aucune connexion {engine} enregistrée.</p>
      )}

      {/* List */}
      {filtered.map(cred => {
        const sel = selectedId === cred.id;
        const readOk = canRead(cred, role);
        const writeOk = canWrite(cred, role);
        return (
          <div key={cred.id} className={cn(
            "border rounded p-2 space-y-1.5 text-[11px]",
            sel ? "border-primary bg-[hsl(var(--primary)/0.05)]" : "border-border bg-card"
          )}>
            <div className="flex items-center gap-1.5">
              <KeyRound className="w-3 h-3 text-primary shrink-0" />
              <button
                onClick={() => readOk && onSelect(cred)}
                disabled={!readOk}
                className={cn("flex-1 text-left font-medium truncate", readOk ? "text-foreground" : "text-muted-foreground line-through")}
                title={readOk ? "Sélectionner cette connexion" : "Pas de droit de lecture"}
              >
                {cred.name}
              </button>
              {readOk ? <ShieldCheck className="w-3 h-3 text-[hsl(var(--success))]" /> : <ShieldAlert className="w-3 h-3 text-destructive" />}
              <button onClick={() => removeCred(cred.id)} className="text-muted-foreground hover:text-destructive">
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
            <p className="text-[10px] text-muted-foreground truncate">
              {cred.user}@{cred.host}:{cred.port}/{cred.database || "—"} {cred.ssl && "· SSL"}
            </p>
            <div className="flex flex-wrap gap-1 text-[9px]">
              <span className="px-1.5 py-0.5 rounded bg-[hsl(var(--info))/0.1] text-[hsl(var(--info))]">read: {cred.rolesRead.join(",") || "—"}</span>
              <span className="px-1.5 py-0.5 rounded bg-[hsl(var(--warning))/0.1] text-[hsl(var(--warning))]">write: {cred.rolesWrite.join(",") || "—"}</span>
            </div>
            <div className="flex items-center gap-1 flex-wrap">
              <Button size="sm" variant="outline" className="h-6 px-2 text-[10px]" onClick={() => testConnection(cred)} disabled={testing === cred.id}>
                {testing === cred.id ? <Loader2 className="w-3 h-3 animate-spin" /> : "Test connexion"}
              </Button>
              <Button size="sm" variant="outline" className="h-6 px-2 text-[10px]" onClick={() => testPermissions(cred)} disabled={permTesting === cred.id}>
                {permTesting === cred.id ? <Loader2 className="w-3 h-3 animate-spin" /> : "Test droits"}
              </Button>
              <Button size="sm" variant="outline" className="h-6 px-2 text-[10px]" onClick={() => setShowRotate(cred.id)}>
                <RefreshCw className="w-3 h-3 mr-0.5" /> Rotation
              </Button>
              <Button size="sm" variant="ghost" className="h-6 px-2 text-[10px]" onClick={() => { setDraft({ ...cred }); setEditingId(cred.id); }}>
                Éditer
              </Button>
            </div>
            {cred.lastPermissionsCheck && (
              <pre className="text-[9px] bg-muted/40 border border-border/40 rounded p-1 max-h-20 overflow-auto whitespace-pre-wrap">
                {cred.lastPermissionsCheck.ok ? "✓" : "✗"} {new Date(cred.lastPermissionsCheck.at).toLocaleString("fr-FR")}
                {"\n"}{cred.lastPermissionsCheck.summary.slice(0, 400)}
              </pre>
            )}
            {showRotate === cred.id && (
              <div className="flex items-center gap-1 pt-1 border-t border-border/40">
                <Input type="password" placeholder="Nouveau mot de passe" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} className="h-6 text-[10px]" />
                <Button size="sm" className="h-6 px-2 text-[10px]" onClick={() => rotate(cred)} disabled={!newPwd}>OK</Button>
                <Button size="sm" variant="ghost" className="h-6 px-1 text-[10px]" onClick={() => { setShowRotate(null); setNewPwd(""); }}>✕</Button>
              </div>
            )}
          </div>
        );
      })}

      {/* New / edit form */}
      {editingId && draft && (
        <div className="border border-primary/40 rounded p-2 space-y-1.5 bg-[hsl(var(--primary)/0.03)]">
          <p className="text-[11px] font-semibold text-foreground flex items-center gap-1">
            <Lock className="w-3 h-3" /> {vault.find(v => v.id === draft.id) ? "Modifier" : "Nouvelle connexion"}
          </p>
          <Input placeholder="Nom (ex: Prod replica)" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className="h-7 text-xs" />
          <div className="grid grid-cols-2 gap-1">
            <Input placeholder="Host" value={draft.host} onChange={(e) => setDraft({ ...draft, host: e.target.value })} className="h-7 text-xs" />
            <Input placeholder="Port" value={draft.port} onChange={(e) => setDraft({ ...draft, port: e.target.value })} className="h-7 text-xs" />
          </div>
          <Input placeholder="Database" value={draft.database} onChange={(e) => setDraft({ ...draft, database: e.target.value })} className="h-7 text-xs" />
          <div className="grid grid-cols-2 gap-1">
            <Input placeholder="User" value={draft.user} onChange={(e) => setDraft({ ...draft, user: e.target.value })} className="h-7 text-xs" />
            <Input
              type="password"
              placeholder={draft.passwordEnc ? "•••••• (chiffré)" : "Password"}
              onChange={(e) => setDraft({ ...draft, passwordEnc: encodePassword(e.target.value) })}
              className="h-7 text-xs"
            />
          </div>
          <label className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
            <input type="checkbox" checked={draft.ssl} onChange={(e) => setDraft({ ...draft, ssl: e.target.checked })} />
            SSL / TLS
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            <div>
              <p className="text-[10px] text-muted-foreground mb-0.5">Lecture autorisée</p>
              {ROLES.map(r => (
                <label key={r} className="flex items-center gap-1 text-[10px]">
                  <input
                    type="checkbox"
                    checked={draft.rolesRead.includes(r)}
                    onChange={(e) => setDraft({
                      ...draft,
                      rolesRead: e.target.checked ? [...draft.rolesRead, r] : draft.rolesRead.filter(x => x !== r),
                    })}
                  />
                  {r}
                </label>
              ))}
            </div>
            <div>
              <p className="text-[10px] text-muted-foreground mb-0.5">Écriture autorisée</p>
              {ROLES.map(r => (
                <label key={r} className="flex items-center gap-1 text-[10px]">
                  <input
                    type="checkbox"
                    checked={draft.rolesWrite.includes(r)}
                    onChange={(e) => setDraft({
                      ...draft,
                      rolesWrite: e.target.checked ? [...draft.rolesWrite, r] : draft.rolesWrite.filter(x => x !== r),
                    })}
                  />
                  {r}
                </label>
              ))}
            </div>
          </div>
          <div className="flex gap-1 pt-1">
            <Button size="sm" className="h-7 text-xs" onClick={saveDraft}>Enregistrer</Button>
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => { setEditingId(null); setDraft(null); }}>Annuler</Button>
          </div>
        </div>
      )}

      {!editingId && (
        <Button size="sm" variant="outline" onClick={startNew} className="w-full h-7 text-[11px]">
          <Plus className="w-3 h-3 mr-1" /> Ajouter une connexion {engine}
        </Button>
      )}
    </div>
  );
}

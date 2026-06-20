import { useEffect, useState } from "react";
import AppLayout from "@/components/AppLayout";
import pgClient from "@/integrations/postgresql/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useThemeApplication } from "@/hooks/useTheme";
import { Loader2, LogOut, ShieldCheck } from "lucide-react";

interface ProfileRow {
  user_id: string;
  display_name: string | null;
  avatar_url: string | null;
  preferences: { theme?: string; language?: string };
}

export default function Profile() {
  const { user, signOut } = useAuth();
  const { toast } = useToast();
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [theme, setTheme] = useState<"light" | "dark" | "system">("light");
  const [language, setLanguage] = useState("fr");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(true);
  const [roles, setRoles] = useState<string[]>([]);
  const [model, setModel] = useState('gemini-3-flash-preview');
  const [apiKey, setApiKey] = useState('');
  const [configLoading, setConfigLoading] = useState(false);
  const [configSaving, setConfigSaving] = useState(false);
  const [configMessage, setConfigMessage] = useState('');

  const canManageModelConfig = roles.includes('admin') || user?.email === 'babacardiop8@esp.sn';

  // Appliquer le thème au DOM quand il change
  useThemeApplication(theme);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const p = await pgClient.getProfile(user.id);
      const data = p?.rows?.[0];
      if (data) {
        setProfile(data as any);
        setDisplayName(data.display_name || "");
        const prefs = (data.preferences as any) || {};
        setTheme(prefs.theme || "light");
        setLanguage(prefs.language || "fr");
      }
      const r = await pgClient.getUserRoles(user.id);
      setRoles((r?.rows || []).map((x: any) => x.role));
      setLoading(false);
    })();
  }, [user]);

  useEffect(() => {
    if (!canManageModelConfig) return;

    setConfigLoading(true);
    pgClient.getAdminModelConfig()
      .then((data: any) => {
        const config = data?.config || {};
        setModel(config.model || 'gemini-3-flash-preview');
        setApiKey('');
      })
      .catch((err) => {
        console.error('Failed to load model config', err);
      })
      .finally(() => setConfigLoading(false));
  }, [canManageModelConfig]);

  const saveModelConfig = async () => {
    if (!canManageModelConfig) return;
    setConfigSaving(true);
    setConfigMessage('');
    try {
      await pgClient.saveAdminModelConfig({ model, apiKey });
      setConfigMessage('Configuration du modèle enregistrée.');
      setApiKey('');
    } catch (err: any) {
      setConfigMessage(err?.message || 'Erreur lors de l’enregistrement.');
    } finally {
      setConfigSaving(false);
    }
  };

  if (loading) {
    return <AppLayout title="Profil" subtitle=""><div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin" /></div></AppLayout>;
  }

  const saveProfile = async () => {
    if (!user) return;
    try {
      const res = await pgClient.updateProfile(user.id, { display_name: displayName, preferences: { theme, language } });
      if (res?.rows) {
        toast({ title: "Profil mis à jour" });
      }
    } catch (err: any) {
      toast({ title: "Erreur", description: err?.message || String(err), variant: "destructive" });
    }
  };

  const updatePassword = async () => {
    if (newPassword.length < 8) {
      toast({ title: "Mot de passe trop court", variant: "destructive" });
      return;
    }
    try {
      // use backend auth service to update password
      const { authService } = await import("@/integrations/postgresql/auth");
      await authService.updatePassword(newPassword);
      toast({ title: "Mot de passe mis à jour" });
      setNewPassword("");
    } catch (err: any) {
      toast({ title: "Erreur", description: err?.message || String(err), variant: "destructive" });
    }
  };

  if (loading) {
    return <AppLayout title="Profil" subtitle=""><div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin" /></div></AppLayout>;
  }

  return (
    <AppLayout title="Mon profil" subtitle={user?.email || ""}>
      <div className="max-w-2xl space-y-6">
        <section className="surface-elevated rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Informations</h2>
            <div className="flex items-center gap-1.5 text-xs text-emerald-600">
              <ShieldCheck className="w-3.5 h-3.5" />
              {roles.includes("admin") ? "Administrateur" : "Utilisateur"}
            </div>
          </div>
          <div className="space-y-2">
            <Label>Nom affiché</Label>
            <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Thème</Label>
              <select value={theme} onChange={(e) => setTheme(e.target.value as "light" | "dark" | "system")} className="w-full h-10 px-3 rounded-md border border-border bg-background text-sm">
                <option value="light">Clair</option>
                <option value="dark">Sombre</option>
                <option value="system">Système</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label>Langue</Label>
              <select value={language} onChange={(e) => setLanguage(e.target.value)} className="w-full h-10 px-3 rounded-md border border-border bg-background text-sm">
                <option value="fr">Français</option>
                <option value="en">English</option>
              </select>
            </div>
          </div>
          <Button onClick={saveProfile}>Enregistrer</Button>
        </section>

        <section className="surface-elevated rounded-lg p-5 space-y-4">
          <h2 className="text-sm font-semibold">Sécurité — Changer le mot de passe</h2>
          <div className="space-y-2">
            <Label>Nouveau mot de passe</Label>
            <Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} minLength={8} autoComplete="new-password" />
          </div>
          <Button variant="outline" onClick={updatePassword} disabled={!newPassword}>Mettre à jour le mot de passe</Button>
        </section>

        {canManageModelConfig ? (
          <section className="surface-elevated rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Configuration du modèle Atlas Gemini</h2>
              <span className="text-xs text-slate-500">Utilisé par le chatbot Atlas</span>
            </div>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Modèle Gemini</Label>
                <Input value={model} onChange={(e) => setModel(e.target.value)} placeholder="gemini-3-flash-preview" />
              </div>
              <div className="space-y-2">
                <Label>Clé API Google Gemini</Label>
                <Input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="Clé API masquée" />
                <p className="text-xs text-slate-500">Cette clé est stockée côté serveur et servira au chatbot.</p>
              </div>
              {configMessage ? <div className="text-sm text-emerald-600">{configMessage}</div> : null}
              <Button onClick={saveModelConfig} disabled={configSaving || configLoading}>
                {configSaving ? 'Enregistrement...' : 'Enregistrer la configuration'}
              </Button>
            </div>
          </section>
        ) : null}

        <section className="surface-elevated rounded-lg p-5">
          <Button variant="destructive" onClick={signOut} className="gap-2">
            <LogOut className="w-4 h-4" /> Se déconnecter
          </Button>
        </section>
      </div>
    </AppLayout>
  );
}

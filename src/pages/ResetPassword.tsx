import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { authService } from "@/integrations/postgresql/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";

export default function ResetPassword() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Password reset via email is not implemented in the local backend yet.
    setReady(false);
  }, []);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      toast({ title: "Mot de passe trop court", variant: "destructive" });
      return;
    }
    setBusy(true);
    try {
      await authService.updatePassword(password);
      setBusy(false);
      toast({ title: "Mot de passe mis à jour" });
      navigate("/dashboard", { replace: true });
    } catch (err: any) {
      setBusy(false);
      toast({ title: "Erreur", description: err?.message || String(err), variant: "destructive" });
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-md surface-elevated rounded-xl border border-border p-6">
        <h1 className="text-lg font-semibold mb-4">Réinitialiser le mot de passe</h1>
        {!ready ? (
          <p className="text-sm text-muted-foreground">Lien invalide ou expiré. Recommencez depuis la page de connexion.</p>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="np">Nouveau mot de passe</Label>
              <Input id="np" type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required autoComplete="new-password" />
            </div>
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : "Mettre à jour"}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}

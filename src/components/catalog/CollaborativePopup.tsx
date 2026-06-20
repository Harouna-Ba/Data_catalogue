import { useMemo } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Users } from "lucide-react";

export interface CollaborationMessage {
  id: string;
  author: string;
  content: string;
  ts: Date;
  type?: "invitation" | "message" | "system";
  target?: string | null;
}

export interface CollaborationState {
  members: string[];
  messages: CollaborationMessage[];
}

interface CollaborativePopupProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string | null;
  projectName: string;
  inviteInput: string;
  setInviteInput: (value: string) => void;
  onSendInvite: () => void;
  collaboration: CollaborationState;
  setCollaboration: (c: CollaborationState) => void;
}

export default function CollaborativePopup({
  open,
  onOpenChange,
  projectId,
  projectName,
  inviteInput,
  setInviteInput,
  onSendInvite,
  collaboration,
  setCollaboration,
}: CollaborativePopupProps) {
  const { user } = useAuth();
  const currentUser = user?.profile?.name || user?.email || null;

  const activeProjectLabel = projectId ? projectName : "Aucun projet sélectionné";

  // find any invitation messages targeted at the current user
  const pending = useMemo(
    () => collaboration.messages.find((m) => m.type === "invitation" && m.target && currentUser && m.target === currentUser) || null,
    [collaboration.messages, currentUser]
  );

  const confirm = () => {
    if (!pending || !currentUser) return;
    // add a confirmation message from the user
    setCollaboration({
      ...collaboration,
      members: collaboration.members.includes(currentUser) ? collaboration.members : [...collaboration.members, currentUser],
      messages: [
        ...collaboration.messages,
        {
          id: crypto.randomUUID(),
          author: currentUser,
          content: `${currentUser} a accepté l'invitation pour le projet « ${projectName} ».`,
          ts: new Date(),
          type: "system",
          target: null,
        },
      ],
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invitation de collaboration</DialogTitle>
          <DialogDescription>
            Invitez un utilisateur sur le projet sélectionné ou confirmez une invitation reçue.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="rounded-lg border border-border bg-muted p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground mb-2">
              <Users className="w-4 h-4" />
              <span>Projet cible</span>
            </div>
            <div className="text-sm text-muted-foreground">{activeProjectLabel}</div>
          </div>

          {pending ? (
            <div className="rounded-3xl border border-red-500/30 bg-red-950/20 p-4 text-sm text-red-100">
              <div className="mb-2 font-semibold text-red-200">Invitation reçue</div>
              <p className="leading-6 text-red-100">{pending.author} vous a invité à collaborer. Cliquez sur <span className="font-semibold">Confirmer</span> pour accepter l'invitation et activer le chat.</p>
            </div>
          ) : (
            <div className="rounded-lg border border-border bg-[hsl(var(--card))] p-4">
              <div className="mb-2 text-sm font-semibold text-foreground">Inviter un collaborateur</div>
              <Input
                value={inviteInput}
                onChange={(e) => setInviteInput(e.target.value)}
                placeholder="Entrez un email ou un nom"
                onKeyDown={(e) => e.key === "Enter" && onSendInvite()}
              />
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Fermer
          </Button>
          {pending ? (
            <Button onClick={confirm}>Confirmer</Button>
          ) : (
            <Button onClick={onSendInvite}>Envoyer l'invitation</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

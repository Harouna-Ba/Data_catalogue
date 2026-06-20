import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CollaborationMessage, CollaborationState } from "@/components/catalog/CollaborativePopup";
import { MessageSquare, Users, X } from "lucide-react";

interface CollaborativeChatPanelProps {
  open: boolean;
  onClose: () => void;
  projectName: string;
  collaboration: CollaborationState;
  setCollaboration: (collaboration: CollaborationState) => void;
  currentUser: string;
}

export default function CollaborativeChatPanel({
  open,
  onClose,
  projectName,
  collaboration,
  setCollaboration,
  currentUser,
}: CollaborativeChatPanelProps) {
  const [messageInput, setMessageInput] = useState("");

  if (!open) {
    return null;
  }

  const postMessage = () => {
    const content = messageInput.trim();
    if (!content) return;
    const message: CollaborationMessage = {
      id: crypto.randomUUID(),
      author: currentUser || "Invité",
      content,
      ts: new Date(),
    };
    setCollaboration({ ...collaboration, messages: [...collaboration.messages, message] });
    setMessageInput("");
  };

  return (
    <div className="fixed bottom-20 right-6 z-50 flex h-[520px] w-[360px] max-w-[90vw] flex-col overflow-hidden rounded-[32px] border border-border bg-[hsl(var(--card))] shadow-2xl shadow-black/10 ring-1 ring-border">
      <div className="flex items-center justify-between gap-2 border-b border-border bg-[hsl(var(--surface-sunken))] px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <MessageSquare className="h-4 w-4 text-muted-foreground" />
          <div>
            <div>Chat collaboratif</div>
            <div className="text-xs text-muted-foreground">{projectName}</div>
          </div>
        </div>
        <button onClick={onClose} className="inline-flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition hover:bg-[hsl(var(--surface-elevated))] hover:text-foreground">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-hidden bg-[hsl(var(--surface-sunken))] p-4">
        <div className="mb-3 rounded-3xl border border-border bg-[hsl(var(--card))] p-3 text-xs uppercase tracking-[0.15em] text-muted-foreground">
          Participants ({collaboration.members.length})
        </div>
        <div className="mb-4 space-y-2 overflow-y-auto pr-1 text-sm text-foreground" style={{ maxHeight: 210 }}>
          {collaboration.members.length > 0 ? (
            collaboration.members.map((member) => (
              <div key={member} className="rounded-2xl border border-border bg-[hsl(var(--surface-elevated))] px-3 py-2">
                <div className="font-medium text-foreground">{member}</div>
              </div>
            ))
          ) : (
            <div className="rounded-2xl border border-dashed border-border bg-[hsl(var(--surface-elevated))] px-3 py-3 text-muted-foreground">
              Aucun collaborateur invité pour le moment.
            </div>
          )}
        </div>

        <div className="rounded-[28px] border border-border bg-[hsl(var(--card))] p-3 shadow-sm shadow-slate-100">
          <div className="mb-3 flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">
            <Users className="h-3.5 w-3.5" /> Conversation
          </div>
          <div className="space-y-3 overflow-y-auto pr-1 text-sm text-foreground" style={{ maxHeight: 190 }}>
            {collaboration.messages.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-[hsl(var(--surface-sunken))] px-3 py-4 text-muted-foreground">
                Ouvrez le chat pour démarrer une discussion avec votre équipe.
              </div>
            ) : (
              collaboration.messages.map((message) => (
                <div key={message.id} className="rounded-2xl border border-border bg-[hsl(var(--surface-sunken))] px-3 py-3">
                  <div className="mb-1 text-xs text-muted-foreground">
                    {message.author} • {new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short" }).format(new Date(message.ts))}
                  </div>
                  <div className="text-sm text-foreground whitespace-pre-wrap">{message.content}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="border-t border-border bg-[hsl(var(--card))] px-4 py-4">
        <div className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Nouveau message</div>
        <textarea
          value={messageInput}
          onChange={(e) => setMessageInput(e.target.value)}
          placeholder="Écrire un message..."
          className="h-24 w-full resize-none rounded-2xl border border-border bg-[hsl(var(--surface-sunken))] px-3 py-2 text-sm text-foreground outline-none transition focus:border-border focus:bg-[hsl(var(--card))]"
        />
        <Button onClick={postMessage} className="mt-3 w-full">
          Envoyer
        </Button>
      </div>
    </div>
  );
}

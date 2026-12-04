import { Search } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatRelative } from "@/lib/domain/datetime";
import { formatPhone } from "@/lib/domain/phone";
import type { ConversationListItem } from "@/lib/whatsapp/types";

export function conversationTitle(conversation: ConversationListItem): string {
  return (
    conversation.contact_name ||
    conversation.display_name ||
    formatPhone(conversation.phone_number) ||
    "Contato sem número"
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

type Props = {
  conversations: ConversationListItem[];
  selectedId: string | null;
  search: string;
  onSearchChange: (value: string) => void;
  onSelect: (conversation: ConversationListItem) => void;
};

export function ConversationList({
  conversations,
  selectedId,
  search,
  onSearchChange,
  onSelect,
}: Props) {
  return (
    <div className="flex h-full min-h-0 flex-col bg-card">
      <div className="shrink-0 border-b p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-bold">Conversas recentes</h2>
          <span className="numeric text-xs text-muted-foreground">{conversations.length}</span>
        </div>
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Nome ou telefone"
            aria-label="Buscar conversa"
            className="bg-background pl-9"
          />
        </div>
      </div>

      {conversations.length === 0 ? (
        <div className="p-5 text-sm">
          <p className="font-semibold">Nenhuma conversa encontrada</p>
          <p className="mt-1 leading-relaxed text-muted-foreground">
            Tente outro nome ou telefone.
          </p>
        </div>
      ) : (
        <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
          {conversations.map((conversation) => {
            const selected = conversation.id === selectedId;
            const title = conversationTitle(conversation);
            return (
              <li key={conversation.id}>
                <button
                  type="button"
                  onClick={() => onSelect(conversation)}
                  aria-current={selected ? "true" : undefined}
                  className={cn(
                    "relative flex min-h-[76px] w-full min-w-0 items-start gap-3 rounded-lg px-3 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                    selected ? "bg-accent" : "hover:bg-muted/70",
                  )}
                >
                  {selected && (
                    <span className="absolute inset-y-3 left-0 w-0.5 rounded-full bg-primary" />
                  )}
                  <span
                    className={cn(
                      "grid size-10 shrink-0 place-items-center rounded-full text-xs font-bold",
                      selected
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary text-secondary-foreground",
                    )}
                    aria-hidden
                  >
                    {initials(title)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="min-w-0 flex-1 truncate font-display text-sm font-bold">
                        {title}
                      </span>
                      {conversation.last_message_at && (
                        <span className="shrink-0 text-[10px] text-muted-foreground">
                          {formatRelative(conversation.last_message_at)}
                        </span>
                      )}
                    </span>
                    <span className="mt-1 flex min-w-0 items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                        {conversation.last_message_preview ?? "Sem mensagens"}
                      </span>
                      {conversation.unread_count > 0 && (
                        <Badge className="numeric shrink-0 px-2">{conversation.unread_count}</Badge>
                      )}
                    </span>
                    {!conversation.contact_id && (
                      <span className="mt-1 block text-[11px] font-medium text-warning-foreground">
                        Sem cliente vinculado
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

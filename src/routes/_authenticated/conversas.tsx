import { useEffect, useRef, useState } from "react";
import { CalendarClock } from "lucide-react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";

import { AppShell } from "@/components/app-shell";
import { ChatWindow } from "@/components/whatsapp/chat-window";
import { ConversationList } from "@/components/whatsapp/conversation-list";
import { ConversationFollowup } from "@/components/smart/conversation-followup";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { useWhatsAppRealtime } from "@/hooks/use-whatsapp-realtime";
import { markConversationRead } from "@/lib/whatsapp.functions";
import {
  conversationQuery,
  conversationsQuery,
  whatsappConnectionQuery,
  whatsappKeys,
} from "@/lib/whatsapp.queries";

const searchSchema = z.object({
  conversa: z.string().uuid().optional(),
});

export const Route = createFileRoute("/_authenticated/conversas")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Conversas do WhatsApp | Próximo Passo" },
      {
        name: "description",
        content:
          "Central de conversas do WhatsApp com histórico, envio de mensagens e vínculo com clientes.",
      },
      { property: "og:title", content: "Conversas do WhatsApp | Próximo Passo" },
      {
        property: "og:description",
        content: "Atenda no WhatsApp e mantenha o histórico do cliente organizado.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ConversasPage,
});

function ConversasPage() {
  const { conversa } = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [contextOpen, setContextOpen] = useState(false);
  const replyFocus = useRef(false);
  const replyFromPanel = () => {
    replyFocus.current = true;
    setContextOpen(false);
    window.setTimeout(() => document.getElementById("conversation-message")?.focus(), 350);
  };

  const connection = useQuery(whatsappConnectionQuery());
  const conversations = useQuery(conversationsQuery(search));
  const selectedId = conversa ?? null;
  const detail = useQuery(conversationQuery(selectedId));

  useWhatsAppRealtime(selectedId);

  const readMutation = useMutation({
    mutationFn: (conversationId: string) => markConversationRead({ data: { conversationId } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: whatsappKeys.conversationsRoot }),
  });

  const unread = conversations.data?.find((item) => item.id === selectedId)?.unread_count ?? 0;

  useEffect(() => {
    if (selectedId && unread > 0) readMutation.mutate(selectedId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, unread]);

  return (
    <AppShell
      title="Conversas"
      description="Histórico, resposta e próximo passo em um só lugar"
      actions={
        selectedId && detail.data?.conversation.contact_id ? (
          <Sheet key={selectedId} open={contextOpen} onOpenChange={setContextOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="sm" className="xl:hidden min-h-11">
                <CalendarClock aria-hidden />
                Acompanhamento
              </Button>
            </SheetTrigger>
            <SheetContent
              className="w-full overflow-y-auto sm:max-w-lg"
              onCloseAutoFocus={(event) => {
                if (!replyFocus.current) return;
                event.preventDefault();
                replyFocus.current = false;
                document.getElementById("conversation-message")?.focus();
              }}
            >
              <SheetHeader>
                <SheetTitle>Acompanhamento da conversa</SheetTitle>
                <SheetDescription>
                  Próximo contato, pendências e contexto disponível.
                </SheetDescription>
              </SheetHeader>
              <div className="mt-4 space-y-3">
                <ConversationFollowup
                  onReply={replyFromPanel}
                  contactId={detail.data.conversation.contact_id}
                  conversationId={selectedId}
                />
              </div>
            </SheetContent>
          </Sheet>
        ) : null
      }
    >
      <div className="mx-auto flex h-[calc(100dvh-12rem)] min-h-[28rem] w-full max-w-[1600px] flex-col gap-4 sm:h-[calc(100dvh-10.5rem)] sm:min-h-[30rem]">
        {connection.data && ["not_configured", "connecting"].includes(connection.data.status) && (
          <p className="bg-muted text-muted-foreground shrink-0 rounded-md border px-4 py-3 text-sm">
            Conecte o WhatsApp em Configurações para enviar mensagens.
          </p>
        )}

        {conversations.isLoading ? (
          <LoadingState />
        ) : conversations.isError ? (
          <ErrorState
            title="Não foi possível carregar as conversas."
            onRetry={() => void conversations.refetch()}
          />
        ) : (conversations.data?.length ?? 0) === 0 && search.trim() === "" ? (
          <EmptyState
            title="Nenhuma conversa ainda"
            description="Conecte o WhatsApp em Configurações e importe o histórico recente para começar."
          />
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden rounded-xl border bg-card shadow-panel md:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[18rem_minmax(0,1fr)_22rem]">
            <div className={selectedId ? "hidden min-h-0 border-r md:block" : "min-h-0 border-r"}>
              <ConversationList
                conversations={conversations.data ?? []}
                selectedId={selectedId}
                search={search}
                onSearchChange={setSearch}
                onSelect={(conversation) =>
                  void navigate({ search: { conversa: conversation.id } })
                }
              />
            </div>
            <div className={selectedId ? "min-h-0 min-w-0" : "hidden min-h-0 min-w-0 md:block"}>
              <ChatWindow
                detail={detail.data}
                isLoading={detail.isLoading}
                canSend={connection.data?.status === "connected"}
                onBack={() => void navigate({ search: {} })}
              />
            </div>
            <aside
              className="hidden min-h-0 min-w-0 overflow-y-auto border-l bg-background xl:block"
              aria-label="Acompanhamento da conversa"
            >
              {selectedId && detail.data?.conversation.contact_id ? (
                <>
                  <div className="border-b bg-card px-5 py-4">
                    <h2 className="font-display text-base font-bold">Acompanhamento</h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Contexto e próximo passo desta negociação.
                    </p>
                  </div>
                  <ConversationFollowup
                    onReply={replyFromPanel}
                    key={selectedId}
                    contactId={detail.data.conversation.contact_id}
                    conversationId={selectedId}
                  />
                </>
              ) : (
                <p className="py-6 text-sm text-muted-foreground">
                  Selecione uma conversa vinculada a um cliente.
                </p>
              )}
            </aside>
          </div>
        )}
      </div>
    </AppShell>
  );
}

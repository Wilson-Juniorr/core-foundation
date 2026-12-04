import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, Loader2, Mic, Paperclip, Send, Sparkles, Ellipsis } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { LoadingState } from "@/components/states";
import { formatPhone } from "@/lib/domain/phone";
import { MAX_MEDIA_BYTES } from "@/lib/whatsapp.schemas";
import {
  linkConversationContact,
  listOlderMessages,
  sendWhatsAppMedia,
  sendWhatsAppText,
} from "@/lib/whatsapp.functions";
import { duplicateContactsQuery } from "@/lib/crm.queries";
import { whatsappKeys } from "@/lib/whatsapp.queries";
import type { ConversationDetail, ConversationMessage } from "@/lib/whatsapp/types";
import { AudioRecorderDialog } from "@/components/audio/audio-recorder-dialog";
import { ContactLinkDialog } from "./contact-link-dialog";
import { conversationTitle } from "./conversation-list";
import { IntelligenceStrip } from "@/components/intelligence/intelligence-strip";
import { GenerateMessageDialog } from "@/components/library/generate-message-dialog";
import { MessageBubble } from "./message-bubble";

function mediaTypeFor(file: File): "audio" | "image" | "document" | "video" {
  if (file.type.startsWith("image/")) return "image";
  if (file.type.startsWith("audio/")) return "audio";
  if (file.type.startsWith("video/")) return "video";
  return "document";
}

async function fileToBase64(file: File): Promise<string> {
  const buffer = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (const byte of buffer) binary += String.fromCharCode(byte);
  return btoa(binary);
}

type Props = {
  detail: ConversationDetail | undefined;
  isLoading: boolean;
  canSend: boolean;
  /** Volta para a lista de conversas no layout mobile. */
  onBack?: () => void;
};

export function ChatWindow({ detail, isLoading, canSend, onBack }: Props) {
  const queryClient = useQueryClient();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const conversationKey = detail?.conversation.id ?? "none";
  const text = drafts[conversationKey] ?? "";
  const setText = (value: string) =>
    setDrafts((previous) => ({ ...previous, [conversationKey]: value }));
  const [linkOpen, setLinkOpen] = useState(false);
  const [generateOpen, setGenerateOpen] = useState(false);
  const [recorderOpen, setRecorderOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const listRef = useRef<HTMLUListElement>(null);

  const conversationId = detail?.conversation.id ?? null;
  const unlinkedPhone =
    detail?.conversation && !detail.conversation.contact_id
      ? (detail.conversation.phone_number ?? "")
      : "";

  // Conversa sem cliente vinculado: se o telefone já está no cadastro,
  // sugerimos o vínculo em um clique em vez de exigir busca manual.
  const suggestion = useQuery({
    ...duplicateContactsQuery(unlinkedPhone, ""),
    enabled: Boolean(unlinkedPhone),
  });
  const suggestedContact = unlinkedPhone ? (suggestion.data?.[0] ?? null) : null;

  const linkSuggestion = useMutation({
    mutationFn: (contactId: string) => {
      if (!conversationId) throw new Error("Selecione uma conversa.");
      return linkConversationContact({ data: { conversationId, contactId } });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: whatsappKeys.conversationsRoot });
      if (conversationId) {
        await queryClient.invalidateQueries({
          queryKey: whatsappKeys.conversation(conversationId),
        });
      }
      toast.success("Conversa vinculada ao cliente.");
    },
    onError: () => toast.error("Não foi possível vincular a conversa."),
  });
  const [older, setOlder] = useState<ConversationMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);

  // Cada conversa começa pelas mensagens recentes; o passado vem sob demanda.
  useEffect(() => {
    setOlder([]);
    setHasMore(detail?.hasMore ?? false);
  }, [conversationId, detail?.hasMore]);

  const olderMutation = useMutation({
    mutationFn: () => {
      const oldest = older[0] ?? detail?.messages[0];
      if (!conversationId || !oldest) throw new Error("Nada mais para carregar.");
      return listOlderMessages({ data: { conversationId, before: oldest.sent_at } });
    },
    onSuccess: (result) => {
      setOlder((previous) => [...result.messages, ...previous]);
      setHasMore(result.hasMore);
    },
    onError: (error: Error) => toast.error(error.message),
  });

  useEffect(() => {
    // Rola apenas a lista de mensagens — não o documento inteiro.
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [detail?.messages.length, conversationId]);

  const invalidate = async () => {
    if (!conversationId) return;
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: whatsappKeys.conversation(conversationId) }),
      queryClient.invalidateQueries({ queryKey: whatsappKeys.conversationsRoot }),
    ]);
  };

  const textMutation = useMutation({
    mutationFn: (value: string) => {
      if (!conversationId) throw new Error("Selecione uma conversa.");
      return sendWhatsAppText({ data: { conversationId, text: value } });
    },
    onSuccess: async () => {
      setDrafts((previous) => ({ ...previous, [conversationKey]: "" }));
      await invalidate();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const mediaMutation = useMutation({
    mutationFn: async (file: File) => {
      if (!conversationId) throw new Error("Selecione uma conversa.");
      const base64 = await fileToBase64(file);
      return sendWhatsAppMedia({
        data: {
          conversationId,
          type: mediaTypeFor(file),
          base64,
          mimeType: file.type || "application/octet-stream",
          filename: file.name,
          caption: text.trim() || undefined,
        },
      });
    },
    onSuccess: async () => {
      setText("");
      setRecorderOpen(false);
      await invalidate();
    },

    onError: (error: Error) => toast.error(error.message),
  });

  if (!detail) {
    return (
      <div className="text-muted-foreground flex h-full items-center justify-center p-8 text-sm">
        {isLoading ? <LoadingState /> : "Selecione uma conversa."}
      </div>
    );
  }

  const { conversation } = detail;
  const messages = [...older, ...detail.messages];
  const sending = textMutation.isPending || mediaMutation.isPending;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="grid shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b bg-card px-3 py-3 sm:px-5 sm:py-4">
        {onBack ? (
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label="Voltar para a lista de conversas"
            onClick={onBack}
          >
            <ChevronLeft className="size-5" aria-hidden />
          </Button>
        ) : null}
        <div className={onBack ? "min-w-0 flex-1" : "col-span-2 min-w-0 flex-1"}>
          <h2 className="truncate font-display text-base font-bold">
            {conversationTitle(conversation)}
          </h2>
          <p className="text-muted-foreground text-xs">
            {formatPhone(conversation.phone_number) || "Número indisponível"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {conversation.contact_id ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Opções da conversa">
                  <Ellipsis className="size-5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setGenerateOpen(true)}>
                  <Sparkles className="size-4" />
                  Gerar rascunho
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/clientes/$contactId" params={{ contactId: conversation.contact_id }}>
                    Ver cliente
                  </Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <>
              {suggestedContact ? (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={linkSuggestion.isPending}
                  onClick={() => linkSuggestion.mutate(suggestedContact.id)}
                  title="Este número já está cadastrado"
                >
                  Vincular a {suggestedContact.name}
                </Button>
              ) : null}
              <Button variant="outline" size="sm" onClick={() => setLinkOpen(true)}>
                {suggestedContact ? "Outro cliente" : "Vincular cliente"}
              </Button>
            </>
          )}
        </div>
      </header>

      {conversation.contact_id ? <IntelligenceStrip contactId={conversation.contact_id} /> : null}

      {conversation.contact_id ? (
        <GenerateMessageDialog
          open={generateOpen}
          onOpenChange={setGenerateOpen}
          contactId={conversation.contact_id}
          conversationId={conversation.id}
        />
      ) : null}

      {messages.length === 0 ? (
        <p className="text-muted-foreground flex-1 p-6 text-sm">
          Nenhuma mensagem nesta conversa ainda.
        </p>
      ) : (
        <ul
          ref={listRef}
          className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-background p-4 sm:p-6"
        >
          {hasMore ? (
            <li className="flex justify-center pb-2">
              <Button
                variant="ghost"
                size="sm"
                disabled={olderMutation.isPending}
                onClick={() => olderMutation.mutate()}
              >
                {olderMutation.isPending ? "Carregando…" : "Carregar mensagens anteriores"}
              </Button>
            </li>
          ) : null}
          {messages.map((message) => (
            <MessageBubble key={message.id} message={message} />
          ))}
        </ul>
      )}

      <form
        className="flex shrink-0 items-end gap-2 border-t bg-card p-3 sm:p-4"
        onSubmit={(event) => {
          event.preventDefault();
          const value = text.trim();
          if (!value) return;
          textMutation.mutate(value);
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            if (file.size > MAX_MEDIA_BYTES) {
              toast.error("Arquivo maior que 8 MB.");
              return;
            }
            mediaMutation.mutate(file);
          }}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 shrink-0"
          aria-label="Anexar arquivo"
          disabled={!canSend || sending}
          onClick={() => fileInputRef.current?.click()}
        >
          <Paperclip className="size-4" aria-hidden />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 shrink-0"
          aria-label="Gravar áudio"
          title="Gravar áudio"
          disabled={!canSend || sending}
          onClick={() => setRecorderOpen(true)}
        >
          <Mic className="size-4" aria-hidden />
        </Button>

        <Textarea
          id="conversation-message"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={canSend ? "Mensagem" : "Conecte o WhatsApp para enviar"}
          aria-label="Mensagem"
          rows={1}
          disabled={!canSend || sending}
          className="max-h-32 min-h-11 resize-none bg-background"
        />
        <Button
          type="submit"
          size="icon"
          className="size-11 shrink-0"
          aria-label="Enviar mensagem"
          disabled={!canSend || sending}
        >
          {sending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Send className="size-4" aria-hidden />
          )}
        </Button>
      </form>

      <ContactLinkDialog
        open={linkOpen}
        onOpenChange={setLinkOpen}
        conversationId={conversation.id}
      />

      <AudioRecorderDialog
        open={recorderOpen}
        onOpenChange={setRecorderOpen}
        maxBytes={MAX_MEDIA_BYTES}
        isSaving={mediaMutation.isPending}
        onConfirm={(file) => mediaMutation.mutate(file)}
      />
    </div>
  );
}

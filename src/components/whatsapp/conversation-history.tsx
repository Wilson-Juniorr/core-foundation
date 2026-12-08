import { useQuery } from "@tanstack/react-query";

import { ErrorState, LoadingState } from "@/components/states";
import { conversationQuery } from "@/lib/whatsapp.queries";
import { MessageBubble } from "./message-bubble";

/** Leitura das mensagens recentes na ficha. Não envia nem altera nada. */
export function ConversationHistory({ conversationId }: { conversationId: string }) {
  const detail = useQuery(conversationQuery(conversationId));
  if (detail.isPending) return <LoadingState rows={3} />;
  if (detail.isError)
    return (
      <ErrorState
        title="Não foi possível carregar as mensagens."
        onRetry={() => void detail.refetch()}
      />
    );
  const messages = detail.data.messages;
  if (messages.length === 0)
    return <p className="text-sm text-muted-foreground">Nenhuma mensagem registrada ainda.</p>;
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        {detail.data.hasMore
          ? `Últimas ${messages.length} mensagens. As anteriores continuam no seu WhatsApp.`
          : `${messages.length} ${messages.length === 1 ? "mensagem" : "mensagens"}.`}
      </p>
      <ol
        className="max-h-[32rem] min-w-0 space-y-2 overflow-y-auto rounded-lg border bg-background p-3"
        aria-label="Mensagens recentes"
      >
        {messages.map((message) => (
          <MessageBubble key={message.id} message={message} />
        ))}
      </ol>
    </div>
  );
}

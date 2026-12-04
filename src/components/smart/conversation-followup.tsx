import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { PostQuotePanel } from "./post-quote-panel";
import { AgentHandoffCard } from "./agent-handoff-card";
import { SmartControlCard } from "./smart-control-card";
import { FollowupPanel } from "../followup/followup-panel";
import { Button } from "../ui/button";
import { ErrorState, LoadingState } from "../states";
import { contactDetailQuery } from "@/lib/crm.queries";
import { agentHandoffQuery } from "@/lib/handoff.queries";

/** Shared existing controls, never a second scheduler or sender. */
export function ConversationFollowup({
  contactId,
  conversationId,
  onReply,
}: {
  contactId: string;
  conversationId: string;
  onReply: () => void;
}) {
  const detail = useQuery(contactDetailQuery(contactId));
  const handoff = useQuery(agentHandoffQuery(conversationId));
  if (detail.isPending)
    return (
      <div className="p-5">
        <LoadingState rows={2} />
      </div>
    );
  if (detail.isError)
    return (
      <div className="p-5">
        <ErrorState onRetry={() => detail.refetch()} />
      </div>
    );
  if (detail.data.contact.is_archived)
    return (
      <p className="p-5 text-sm text-muted-foreground">
        Cliente arquivado. Confira os dados na ficha antes de acompanhar.
      </p>
    );
  return (
    <div className="space-y-5 p-4">
      {handoff.data?.customerWaiting && (
        <Button className="min-h-11 w-full" onClick={onReply}>
          Responder cliente
        </Button>
      )}
      <PostQuotePanel
        contactId={contactId}
        opportunities={detail.data.opportunities}
        onCreateOpportunity={() => {}}
        createOpportunityAction={
          <Button asChild variant="outline" className="w-full">
            <Link to="/clientes/$contactId" params={{ contactId }} search={{ aba: "resumo" }}>
              Cadastrar oportunidade na ficha
            </Link>
          </Button>
        }
      />
      <SmartControlCard conversationId={conversationId} compact />
      <AgentHandoffCard conversationId={conversationId} compact />
      <details className="rounded-xl border bg-card px-4 py-3">
        <summary className="min-h-8 cursor-pointer py-2 text-sm font-semibold">
          Outros fluxos e agendamentos
        </summary>
        <div className="pt-3">
          <FollowupPanel contactId={contactId} conversationId={conversationId} compact />
        </div>
      </details>
    </div>
  );
}

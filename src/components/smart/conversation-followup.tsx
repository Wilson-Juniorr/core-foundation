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
  if (detail.isPending) return <LoadingState rows={2} />;
  if (detail.isError) return <ErrorState onRetry={() => detail.refetch()} />;
  if (detail.data.contact.is_archived)
    return (
      <p className="text-sm text-muted-foreground">
        Cliente arquivado. Confira os dados na ficha antes de acompanhar.
      </p>
    );
  return (
    <div className="space-y-4">
      {handoff.data?.customerWaiting && (
        <Button className="mt-4 min-h-11 w-full" onClick={onReply}>
          Responder cliente
        </Button>
      )}
      <SmartControlCard conversationId={conversationId} compact />
      <PostQuotePanel
        contactId={contactId}
        opportunities={detail.data.opportunities}
        onCreateOpportunity={() => {}}
        createOpportunityAction={
          <Button asChild variant="outline">
            <Link to="/clientes/$contactId" params={{ contactId }} search={{ aba: "resumo" }}>
              Cadastrar oportunidade na ficha
            </Link>
          </Button>
        }
      />
      <AgentHandoffCard conversationId={conversationId} />
      <details className="border-t pt-3">
        <summary className="cursor-pointer py-2 text-sm font-medium">
          Outros fluxos e agendamentos
        </summary>
        <div className="pt-3">
          <FollowupPanel contactId={contactId} conversationId={conversationId} compact />
        </div>
      </details>
    </div>
  );
}

import { useQueries, useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { DailyQueueLists } from "@/components/daily-queues";
import { LegacyAdoptionReview } from "@/components/smart/legacy-adoption-review";
import { ErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { attentionQuery } from "@/lib/attention.queries";
import { contactsQuery, contactSignalsQuery, opportunitiesQuery } from "@/lib/crm.queries";
import { conversationsQuery } from "@/lib/whatsapp.queries";
import { dailyOperation } from "@/lib/daily-operation";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Hoje — Próximo Passo" },
      {
        name: "description",
        content:
          "Pendências, retornos do dia e acompanhamento automático da sua operação comercial.",
      },
      { property: "og:title", content: "Hoje — Próximo Passo" },
      {
        property: "og:description",
        content: "Sua fila de respostas, retornos e próximos contatos.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DashboardPage,
});
function DashboardPage() {
  const contacts = useQuery(contactsQuery());
  const opportunities = useQuery(opportunitiesQuery());
  const attention = useQuery(attentionQuery({ sync: false }));
  const conversations = useQuery(conversationsQuery(""));
  const ids = (contacts.data ?? []).map((c) => c.id);
  const chunks = Array.from({ length: Math.ceil(ids.length / 200) }, (_, i) =>
    ids.slice(i * 200, (i + 1) * 200),
  );
  const signals = useQueries({ queries: chunks.map((chunk) => contactSignalsQuery(chunk)) });
  const queries = [contacts, opportunities, attention, conversations, ...signals];
  const failed = queries.some((q) => q.isError);
  const loading = queries.some((q) => q.isPending);
  const queues = dailyOperation({
    contacts: contacts.data ?? [],
    opportunities: opportunities.data ?? [],
    attention: attention.data?.items ?? [],
    conversations: conversations.data ?? [],
    signals: signals.flatMap((q) => q.data ?? []),
    now: new Date(),
  });
  return (
    <AppShell
      title="Hoje"
      description={`${new Intl.DateTimeFormat("pt-BR", {
        timeZone: "America/Sao_Paulo",
        weekday: "long",
        day: "numeric",
        month: "long",
      }).format(new Date())} · horários em São Paulo`}
    >
      <div className="mx-auto max-w-6xl">
        <LegacyAdoptionReview />
        {failed ? (
          <ErrorState
            title="A fila não pôde ser confirmada"
            description="Não considere uma lista incompleta como ausência de pendências."
            onRetry={() => {
              for (const q of queries) void q.refetch();
            }}
          />
        ) : loading ? (
          <LoadingState rows={6} />
        ) : (
          <DailyQueueLists
            queues={queues}
            coverage={{
              contacts: contacts.data?.length ?? 0,
              signals: signals.reduce((total, query) => total + (query.data?.length ?? 0), 0),
              conversations: conversations.data?.length ?? 0,
              opportunities: opportunities.data?.length ?? 0,
              limitReached:
                (contacts.data?.length ?? 0) >= 100 ||
                (conversations.data?.length ?? 0) >= 200 ||
                (opportunities.data?.length ?? 0) >= 500,
            }}
          />
        )}
        <div className="mt-6 flex flex-wrap gap-2 border-t pt-4">
          <Button asChild variant="ghost">
            <Link to="/atencao">Todas as pendências</Link>
          </Button>
          <Button asChild variant="ghost">
            <Link to="/followups">Todos os acompanhamentos</Link>
          </Button>
        </div>
      </div>
    </AppShell>
  );
}

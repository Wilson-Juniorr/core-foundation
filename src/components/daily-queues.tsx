import { Link } from "@tanstack/react-router";
import { ArrowRight, CalendarClock, UserRound, Bot } from "lucide-react";
import { Button } from "./ui/button";
import { EmptyState } from "./states";
import type { DailyQueues, DailyRow } from "@/lib/daily-operation";
const formatDateTime = (at: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(at));

function QueueRow({ row }: { row: DailyRow }) {
  return (
    <li className="grid min-w-0 gap-3 border-b py-4 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <div className="min-w-0 space-y-1">
        <Link
          to="/clientes/$contactId"
          params={{ contactId: row.contactId }}
          className="font-semibold text-primary hover:underline"
        >
          {row.name}
        </Link>
        <p className={row.overdue ? "text-sm font-medium text-destructive" : "text-sm font-medium"}>
          {row.situation}
        </p>
        <p className="text-sm">
          {row.objective} · {row.at ? `${formatDateTime(row.at)} · São Paulo` : "Sem data definida"}
        </p>
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          {row.responsible === "Você" ? (
            <UserRound className="size-3 shrink-0" />
          ) : (
            <Bot className="size-3 shrink-0" />
          )}
          {row.responsible}
        </p>
        <p className="break-words text-sm text-muted-foreground">{row.reason}</p>
      </div>
      <Button
        asChild
        variant={row.action === "Responder cliente" ? "default" : "outline"}
        className="min-h-11 justify-between sm:shrink-0"
      >
        {row.action === "Responder cliente" && row.conversationId ? (
          <Link to="/conversas" search={{ conversa: row.conversationId }}>
            {row.action}
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        ) : (
          <Link
            to="/clientes/$contactId"
            params={{ contactId: row.contactId }}
            search={{ aba: row.action === "Abrir tarefa" ? "resumo" : "acompanhamento" }}
          >
            {row.action}
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        )}
      </Button>
    </li>
  );
}
export function DailyQueueLists({ queues }: { queues: DailyQueues }) {
  return (
    <div className="space-y-8">
      {(
        [
          {
            key: "needsYou",
            title: "Precisa de você",
            icon: UserRound,
            empty: "Nenhuma pendência nesta lista",
          },
          {
            key: "today",
            title: "Retornos de hoje",
            icon: CalendarClock,
            empty: "Nenhum retorno previsto para hoje ou atrasado",
          },
          {
            key: "automatic",
            title: "Acompanhamento automático",
            icon: Bot,
            empty: "Nenhum próximo contato automático nesta lista",
          },
        ] as const
      ).map(({ key, title, icon: Icon, empty }) => (
        <section key={key} aria-label={title}>
          <h2 className="flex items-center gap-2 border-b pb-3 text-base font-semibold">
            <Icon className="size-5 text-primary" aria-hidden />
            {title}
            <span className="ml-auto text-sm font-normal text-muted-foreground">
              {queues[key].length}
            </span>
          </h2>
          {queues[key].length ? (
            <ul>
              {queues[key].map((row) => (
                <QueueRow key={row.id} row={row} />
              ))}
            </ul>
          ) : (
            <div className="py-4">
              <EmptyState title={empty} description="Nenhum item nos dados carregados." />
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

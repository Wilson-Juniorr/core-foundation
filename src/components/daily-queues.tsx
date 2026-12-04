import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Bot,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Info,
  UserRound,
} from "lucide-react";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { EmptyState } from "./states";
import { cn } from "@/lib/utils";
import type { DailyQueues, DailyRow } from "@/lib/daily-operation";

export type DailyCoverage = {
  contacts: number;
  signals: number;
  conversations: number;
  opportunities: number;
  limitReached: boolean;
};

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function QueueRow({ row, queue }: { row: DailyRow; queue: keyof DailyQueues }) {
  const primary = queue === "needsYou";
  const link =
    row.action === "Responder cliente" && row.conversationId ? (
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
    );

  return (
    <li className="grid min-w-0 gap-4 px-4 py-5 sm:px-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(12rem,0.8fr)_auto] lg:items-center">
      <div className="flex min-w-0 items-start gap-3">
        <span
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-full text-xs font-bold",
            primary ? "bg-primary/10 text-primary" : "bg-secondary text-secondary-foreground",
          )}
          aria-hidden
        >
          {initials(row.name)}
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Link
              to="/clientes/$contactId"
              params={{ contactId: row.contactId }}
              className="truncate font-display text-[15px] font-bold hover:text-primary hover:underline"
            >
              {row.name}
            </Link>
            {row.overdue && <Badge variant="warning">Atrasado</Badge>}
          </div>
          <p
            className={cn(
              "mt-1 text-sm font-semibold",
              row.overdue ? "text-warning-foreground" : "text-foreground",
            )}
          >
            {row.situation}
          </p>
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
            {row.reason}
          </p>
        </div>
      </div>

      <div className="min-w-0 border-l-2 pl-3 lg:border-l-0 lg:pl-0">
        <p className="text-xs font-medium text-muted-foreground">Próximo passo</p>
        <p className="mt-1 text-sm font-semibold">
          {row.objective.replace("follow-up", "contato")}
        </p>
        <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Clock3 className="size-3.5 shrink-0" aria-hidden />
          {row.at ? `${dateTime.format(new Date(row.at))} · SP` : "Sem data definida"}
        </p>
        <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
          {row.responsible === "Você" ? (
            <UserRound className="size-3.5" aria-hidden />
          ) : (
            <Bot className="size-3.5" aria-hidden />
          )}
          {row.responsible}
        </p>
      </div>

      <Button
        asChild
        variant={primary ? "default" : "outline"}
        className="min-h-11 w-full justify-between lg:w-auto"
      >
        {link}
      </Button>
    </li>
  );
}

const queueMeta = {
  needsYou: {
    title: "Precisa de você",
    short: "Pendências",
    icon: UserRound,
    empty: "Nenhuma pendência para você",
    description: "As respostas, aprovações e bloqueios carregados estão em dia.",
  },
  today: {
    title: "Retornos de hoje",
    short: "Retornos",
    icon: CalendarClock,
    empty: "Nenhum retorno para hoje",
    description: "Retornos previstos e atrasados aparecem aqui, sem confundir atraso com envio.",
  },
  automatic: {
    title: "Acompanhamento automático",
    short: "Automático",
    icon: Bot,
    empty: "Nenhum acompanhamento futuro nesta visão",
    description: "Os próximos contatos automáticos carregados aparecem aqui.",
  },
} as const;

export function DailyQueueLists({
  queues,
  coverage,
}: {
  queues: DailyQueues;
  coverage: DailyCoverage;
}) {
  const [selected, setSelected] = useState<keyof DailyQueues>("needsYou");
  const meta = queueMeta[selected];
  const rows = queues[selected];
  const total = queues.needsYou.length + queues.today.length + queues.automatic.length;

  return (
    <div className="space-y-5">
      <section
        className="overflow-hidden rounded-xl border bg-card shadow-panel"
        aria-label="Resumo da operação"
      >
        <div className="flex flex-wrap items-end justify-between gap-3 px-5 pb-4 pt-5 sm:px-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">
              Sua operação
            </p>
            <h2 className="mt-1 font-display text-xl font-extrabold tracking-tight">
              O que pede atenção agora
            </h2>
          </div>
          <p className="text-sm text-muted-foreground">
            <strong className="font-display text-lg text-foreground">{total}</strong> itens nesta
            visão
          </p>
        </div>
        <div
          className="grid grid-cols-3 border-t"
          role="tablist"
          aria-label="Filtrar fila de trabalho"
        >
          {(Object.keys(queueMeta) as (keyof DailyQueues)[]).map((key, index, keys) => {
            const item = queueMeta[key];
            const Icon = item.icon;
            const active = selected === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls="daily-queue-panel"
                tabIndex={active ? 0 : -1}
                onKeyDown={(event) => {
                  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                  event.preventDefault();
                  const direction = event.key === "ArrowRight" ? 1 : -1;
                  const next = keys[(index + direction + keys.length) % keys.length];
                  if (!next) return;
                  setSelected(next);
                  document.getElementById(`daily-tab-${next}`)?.focus();
                }}
                id={`daily-tab-${key}`}
                onClick={() => setSelected(key)}
                className={cn(
                  "relative flex min-h-20 min-w-0 flex-col items-start justify-center gap-1 border-r px-3 py-3 text-left transition-colors last:border-r-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:flex-row sm:items-center sm:gap-3 sm:px-5",
                  active
                    ? "bg-accent text-foreground"
                    : "bg-card text-muted-foreground hover:bg-muted/60",
                )}
              >
                {active && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-primary" />}
                <span
                  className={cn(
                    "grid size-8 shrink-0 place-items-center rounded-lg",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "bg-secondary text-secondary-foreground",
                  )}
                >
                  <Icon className="size-4" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[11px] font-semibold sm:text-xs">
                    {item.short}
                  </span>
                  <span className="numeric block font-display text-xl font-extrabold leading-tight text-foreground">
                    {queues[key].length}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section
        className="overflow-hidden rounded-xl border bg-card shadow-panel"
        aria-labelledby="daily-list-title"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2">
            <meta.icon className="size-5 text-primary" aria-hidden />
            <h2 id="daily-list-title" className="font-display text-base font-bold">
              {meta.title}
            </h2>
          </div>
          <Badge variant="outline">
            {rows.length} {rows.length === 1 ? "item" : "itens"}
          </Badge>
        </div>
        <div id="daily-queue-panel" role="tabpanel" aria-labelledby={`daily-tab-${selected}`}>
          {rows.length ? (
            <ul className="divide-y">
              {rows.map((row) => (
                <QueueRow key={row.id} row={row} queue={selected} />
              ))}
            </ul>
          ) : (
            <div className="p-4 sm:p-6">
              <EmptyState
                title={meta.empty}
                description={meta.description}
                action={<CheckCircle2 className="size-5 text-success" aria-hidden />}
              />
            </div>
          )}
        </div>
      </section>

      <div className="flex items-start gap-2 rounded-lg border bg-muted/45 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        <p>
          Cobertura carregada: {coverage.contacts}{" "}
          {coverage.contacts === 1 ? "cliente" : "clientes"}, {coverage.signals}{" "}
          {coverage.signals === 1 ? "sinal" : "sinais"} de acompanhamento, {coverage.conversations}{" "}
          {coverage.conversations === 1 ? "conversa" : "conversas"} e {coverage.opportunities}{" "}
          {coverage.opportunities === 1 ? "oportunidade" : "oportunidades"}.
          {coverage.limitReached
            ? " Um limite da consulta foi atingido; esta visão pode não incluir toda a base."
            : " Esta visão reflete somente os dados retornados pelas consultas atuais."}
        </p>
      </div>
    </div>
  );
}

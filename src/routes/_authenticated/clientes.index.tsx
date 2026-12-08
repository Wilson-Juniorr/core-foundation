import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Camera, ChevronRight, Plus, Search, UsersRound } from "lucide-react";
import { useState } from "react";

import { AppShell } from "@/components/app-shell";
import { ContactFormDialog } from "@/components/contact-form-dialog";
import { EmptyState, ErrorState, LoadingState } from "@/components/states";
import { ReadContactDialog, type ReadResult } from "@/components/read-contact-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { contactSignalsQuery, contactsQuery } from "@/lib/crm.queries";
import { formatPhone } from "@/lib/domain/phone";
import { postQuoteOperationalView } from "@/lib/smart/post-quote-view";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const spFormat = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

export const Route = createFileRoute("/_authenticated/clientes/")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Clientes — Próximo Passo" },
      {
        name: "description",
        content: "Cadastro central de clientes com busca, arquivamento e histórico.",
      },
      { property: "og:title", content: "Clientes — Próximo Passo" },
      {
        property: "og:description",
        content: "Cadastro central de clientes com busca, arquivamento e histórico.",
      },
    ],
  }),
  component: ContactsPage,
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

function ContactsPage() {
  const [search, setSearch] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [operationFilter, setOperationFilter] = useState<"all" | "needs_you" | "automatic">("all");
  const [creating, setCreating] = useState(false);
  const [reading, setReading] = useState(false);
  const [printContact, setPrintContact] = useState<ReadResult | null>(null);
  const contacts = useQuery(contactsQuery(search, includeArchived));
  const contactIds = (contacts.data ?? []).map((contact) => contact.id);
  const signals = useQuery(contactSignalsQuery(contactIds));
  const signalById = new Map((signals.data ?? []).map((signal) => [signal.contact_id, signal]));
  const visibleContacts = (contacts.data ?? []).filter((contact) => {
    if (operationFilter === "all") return true;
    const signal = signalById.get(contact.id);
    const operational = postQuoteOperationalView(signal?.post_quote);
    if (!operational && operationFilter === "automatic")
      return signal?.other_followup?.status === "active";
    return operational?.mode === operationFilter;
  });

  return (
    <AppShell
      title="Clientes"
      description="Acompanhamento e próximos passos da sua base"
      actions={
        <>
          <Button variant="outline" onClick={() => setReading(true)}>
            <Camera aria-hidden />
            Cadastrar por print
          </Button>
          <Button onClick={() => setCreating(true)}>
            <Plus aria-hidden />
            Novo cliente
          </Button>
        </>
      }
    >
      <div className="mx-auto max-w-6xl space-y-5">
        <section
          className="grid gap-3 rounded-xl border bg-card p-4 shadow-panel sm:grid-cols-[minmax(0,1fr)_auto]"
          aria-label="Busca e filtros de clientes"
        >
          <div className="relative min-w-0">
            <Search
              className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              className="bg-background pl-9"
              placeholder="Buscar por nome, telefone ou e-mail"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Buscar clientes"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-[auto_minmax(12rem,1fr)] sm:items-center">
            <div className="flex min-h-10 items-center gap-2 px-1">
              <Switch
                id="include-archived"
                checked={includeArchived}
                onCheckedChange={setIncludeArchived}
              />
              <Label htmlFor="include-archived" className="text-sm text-muted-foreground">
                Mostrar arquivados
              </Label>
            </div>
            <Select
              value={operationFilter}
              onValueChange={(value) => setOperationFilter(value as typeof operationFilter)}
            >
              <SelectTrigger
                aria-label="Filtrar acompanhamento"
                className="h-10 w-full bg-background"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os acompanhamentos</SelectItem>
                <SelectItem value="needs_you">Precisa de você</SelectItem>
                <SelectItem value="automatic">Automático</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <UsersRound className="size-4 text-primary" aria-hidden />
            {visibleContacts.length}{" "}
            {visibleContacts.length === 1 ? "cliente nesta visão" : "clientes nesta visão"}
          </p>
          {(contacts.data?.length ?? 0) >= 100 && (
            <p className="text-xs text-warning-foreground">
              Limite de 100 clientes por consulta; refine a busca para conferir a base.
            </p>
          )}
        </div>

        {signals.isError && (
          <p
            role="alert"
            className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            Não foi possível confirmar o acompanhamento. Os clientes continuam visíveis; atualize
            antes de filtrar.
          </p>
        )}

        {contacts.isPending || (operationFilter !== "all" && signals.isPending) ? (
          <LoadingState rows={5} />
        ) : contacts.isError ? (
          <ErrorState onRetry={() => contacts.refetch()} />
        ) : contacts.data.length === 0 ? (
          <EmptyState
            title={search ? "Nenhum cliente encontrado" : "Nenhum cliente cadastrado"}
            description={
              search
                ? "Ajuste a busca ou cadastre um novo cliente com esse contato."
                : "Cadastre o primeiro cliente para começar a acompanhar oportunidades."
            }
            action={
              <Button onClick={() => setCreating(true)}>
                <Plus aria-hidden />
                Novo cliente
              </Button>
            }
          />
        ) : visibleContacts.length === 0 ? (
          <EmptyState
            title="Nenhum cliente neste filtro"
            description="Altere o filtro de acompanhamento para ver os demais clientes."
          />
        ) : (
          <section
            className="overflow-hidden rounded-xl border bg-card shadow-panel"
            aria-label="Lista de clientes"
          >
            <div className="hidden grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(11rem,0.65fr)_2rem] gap-5 border-b bg-muted/40 px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground lg:grid">
              <span>Cliente</span>
              <span>Acompanhamento</span>
              <span>Próximo contato</span>
              <span className="sr-only">Abrir</span>
            </div>
            <ul className="divide-y">
              {visibleContacts.map((contact) => {
                const signal = signalById.get(contact.id);
                const operational = postQuoteOperationalView(signal?.post_quote);
                const needsYou = operational?.mode === "needs_you";
                const primaryAction =
                  needsYou && signal?.post_quote?.run.next_contact_responsible === "human";
                return (
                  <li key={contact.id}>
                    <Link
                      to="/clientes/$contactId"
                      params={{ contactId: contact.id }}
                      search={{ aba: primaryAction ? "acompanhamento" : undefined }}
                      className="group grid min-w-0 gap-4 px-4 py-4 transition-colors hover:bg-accent/45 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:px-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(11rem,0.65fr)_2rem] lg:items-center lg:gap-5"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="grid size-11 shrink-0 place-items-center rounded-full bg-secondary font-display text-xs font-extrabold text-secondary-foreground"
                          aria-hidden
                        >
                          {initials(contact.name)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-display text-[15px] font-bold group-hover:text-primary">
                            {contact.name}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            {formatPhone(contact.phone) ||
                              contact.email ||
                              "Sem contato registrado"}
                          </p>
                          {contact.is_archived && (
                            <Badge variant="outline" className="mt-2">
                              Arquivado
                            </Badge>
                          )}
                        </div>
                      </div>
                      <div className="min-w-0">
                        {operational ? (
                          <>
                            <Badge
                              variant={
                                needsYou
                                  ? "destructive"
                                  : operational.mode === "automatic"
                                    ? "success"
                                    : "outline"
                              }
                            >
                              {needsYou
                                ? "Precisa de você"
                                : operational.mode === "automatic"
                                  ? "Automático"
                                  : "Encerrado"}
                            </Badge>
                            <p className="mt-2 truncate text-sm font-semibold">
                              {operational.nextAction.replace("follow-up", "contato")}
                            </p>
                            <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                              {operational.reason}
                            </p>
                          </>
                        ) : signal?.other_followup ? (
                          <>
                            <Badge
                              variant={
                                signal.other_followup.status === "active" ? "success" : "warning"
                              }
                            >
                              {signal.other_followup.status === "active"
                                ? "Em acompanhamento"
                                : "Pausado"}
                            </Badge>
                            <p className="mt-2 truncate text-sm font-semibold">
                              {signal.other_followup.flow_name}
                            </p>
                          </>
                        ) : (
                          <>
                            <Badge variant="outline">Sem acompanhamento</Badge>
                            <p className="mt-2 text-sm text-muted-foreground">
                              Abra a ficha para configurar
                            </p>
                          </>
                        )}
                        {signal?.followup_status === "paused" && !signal.other_followup && (
                          <p className="mt-1 text-xs font-medium text-warning-foreground">
                            Acompanhamento pausado
                          </p>
                        )}
                        {(signal?.blocked_actions ?? 0) > 0 && (
                          <p className="mt-1 text-xs font-medium text-destructive">
                            Bloqueio para revisar
                          </p>
                        )}
                      </div>
                      <div className="min-w-0 border-l-2 pl-3 lg:border-l-0 lg:pl-0">
                        <p className="text-xs text-muted-foreground">Próximo contato · SP</p>
                        <p className="mt-1 text-sm font-semibold">
                          {operational?.nextAt
                            ? spFormat.format(new Date(operational.nextAt))
                            : !operational && signal?.other_followup?.next_at
                              ? spFormat.format(new Date(signal.other_followup.next_at))
                              : "Sem data definida"}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {operational?.responsible ??
                            (signal?.other_followup?.status === "active"
                              ? "Acompanhamento automático"
                              : "Você")}
                        </p>
                      </div>
                      <span className="hidden size-8 place-items-center rounded-full text-muted-foreground group-hover:bg-primary group-hover:text-primary-foreground lg:grid">
                        <ChevronRight className="size-4" aria-hidden />
                        <span className="sr-only">Abrir cliente</span>
                      </span>
                      <span className="flex items-center gap-1 text-sm font-semibold text-primary lg:hidden">
                        Abrir ficha
                        <ArrowRight className="size-4" aria-hidden />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>

      <ReadContactDialog
        open={reading}
        onOpenChange={setReading}
        onExtracted={(result) => {
          setReading(false);
          setPrintContact(result);
          setCreating(true);
        }}
      />
      <ContactFormDialog
        open={creating}
        onOpenChange={setCreating}
        initialForm={
          printContact
            ? {
                name: printContact.name,
                phone: printContact.phone,
                email: printContact.email,
                source: printContact.source,
                notes: printContact.notes,
                opportunity_title: printContact.opportunity_title,
                create_opportunity: true,
              }
            : null
        }
      />
    </AppShell>
  );
}

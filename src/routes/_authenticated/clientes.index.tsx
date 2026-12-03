import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Camera, Plus, Search } from "lucide-react";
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
  month: "2-digit",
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
    const operational = postQuoteOperationalView(signalById.get(contact.id)?.post_quote);
    return operational?.mode === operationFilter;
  });

  return (
    <AppShell
      title="Clientes"
      description="Todo cliente cadastrado uma única vez, com histórico preservado."
      actions={
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setReading(true)}>
            <Camera className="size-4" />
            Cadastrar por print
          </Button>
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-4" />
            Novo cliente
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-4">
          <div className="relative min-w-56 flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Buscar por nome, telefone ou e-mail"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Buscar clientes"
            />
          </div>
          <div className="flex items-center gap-2">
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
            <SelectTrigger aria-label="Filtrar acompanhamento" className="w-full sm:w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os acompanhamentos</SelectItem>
              <SelectItem value="needs_you">Precisa de você</SelectItem>
              <SelectItem value="automatic">Automático</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {signals.isError && (
          <p role="alert" className="text-sm text-destructive">
            Não foi possível carregar os sinais de acompanhamento. Os clientes continuam visíveis;
            tente atualizar antes de filtrar.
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
                <Plus className="size-4" />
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
          <ul className="divide-y rounded-lg border">
            {visibleContacts.map((contact) => (
              <li key={contact.id}>
                <Link
                  to="/clientes/$contactId"
                  params={{ contactId: contact.id }}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 transition-colors hover:bg-secondary/50"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{contact.name}</p>
                    <p className="truncate text-sm text-muted-foreground">
                      {formatPhone(contact.phone) || contact.email || "Sem contato registrado"}
                    </p>
                    {(() => {
                      const operational = postQuoteOperationalView(
                        signalById.get(contact.id)?.post_quote,
                      );
                      if (!operational) return null;
                      return (
                        <div className="mt-2 max-w-xl text-xs text-muted-foreground">
                          <p>
                            <span className="font-medium text-foreground">
                              {operational.nextAction}
                            </span>
                            {operational.nextAt
                              ? ` · ${spFormat.format(new Date(operational.nextAt))} (São Paulo)`
                              : " · sem data"}
                          </p>
                          <p className="line-clamp-2">
                            {operational.reason} · Responsável: {operational.responsible}
                          </p>
                          {operational.lastAcceptedAt && (
                            <p>
                              Último contato aceito:{" "}
                              {spFormat.format(new Date(operational.lastAcceptedAt))}
                            </p>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {(() => {
                      const signal = signalById.get(contact.id);
                      if (!signal) return null;
                      const operational = postQuoteOperationalView(signal.post_quote);
                      return (
                        <>
                          {operational?.mode === "needs_you" ? (
                            <Badge variant="destructive">Precisa de você</Badge>
                          ) : operational?.mode === "automatic" ? (
                            <Badge variant="secondary">Automático</Badge>
                          ) : null}
                          {signal.blocked_actions > 0 ? (
                            <Badge variant="destructive">Follow-up bloqueado</Badge>
                          ) : signal.followup_status === "active" ? (
                            <Badge>Follow-up ativo</Badge>
                          ) : signal.followup_status === "paused" ? (
                            <Badge variant="secondary">Follow-up pausado</Badge>
                          ) : null}
                        </>
                      );
                    })()}
                    {contact.is_archived ? <Badge variant="outline">Arquivado</Badge> : null}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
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

import { ActivateFollowupDialog } from "@/components/followup/activate-followup-dialog";
import { useState, type ReactNode } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Pause, Play, CalendarClock, Plus, Square, Ellipsis } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  POST_QUOTE_HISTORY_REQUIRED,
  POST_QUOTE_NOTE_MAX,
  POST_QUOTE_NOTE_MIN,
} from "@/lib/smart/post-quote-history";
import { postQuoteOpportunitySelection } from "@/lib/smart/post-quote-opportunity";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import {
  activatePostQuoteFn,
  controlPostQuoteFn,
  postQuoteViewFn,
  resolvePostQuoteFn,
  reviewCustomerWaitFn,
} from "@/lib/post-quote.functions";
// Times are labelled "São Paulo", so render them in that zone regardless of the device.
const spFormat = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const formatDateTime = (value: string) => spFormat.format(new Date(value)).replace(", ", " às ");
import { isPostQuoteManuallyPaused, localInstant } from "@/lib/smart/post-quote-cadence";
import { postQuoteOperationalView } from "@/lib/smart/post-quote-view";
export function PostQuotePanel({
  contactId,
  opportunities,
  onCreateOpportunity,
  createOpportunityAction,
}: {
  contactId: string;
  opportunities: { id: string; title: string; status: string }[];
  onCreateOpportunity: () => void;
  createOpportunityAction?: ReactNode;
}) {
  const client = useQueryClient();
  const view = useServerFn(postQuoteViewFn),
    activate = useServerFn(activatePostQuoteFn),
    control = useServerFn(controlPostQuoteFn),
    resolve = useServerFn(resolvePostQuoteFn),
    reviewWaitCall = useServerFn(reviewCustomerWaitFn);
  const [evidence, setEvidence] = useState("");
  const query = useQuery({
    queryKey: ["post-quote", contactId],
    queryFn: () => view({ data: { contactId } }),
    refetchInterval: 30000,
  });
  const [opportunityId, setOpportunityId] = useState("");
  const [contextNote, setContextNote] = useState("");
  const [activating, setActivating] = useState(false);
  const [historyIssue, setHistoryIssue] = useState<{
    opportunityId: string;
    unavailable: boolean;
    requestedAt?: number;
  }>();
  const { openOpportunities, selectedOpportunity } = postQuoteOpportunitySelection(
    opportunities,
    opportunityId,
  );
  const [at, setAt] = useState("");
  const [rescheduling, setRescheduling] = useState(false);
  const run = query.data?.run,
    action = query.data?.action ?? null;
  const invalidate = () => {
    client.invalidateQueries({ queryKey: ["post-quote"] });
    client.invalidateQueries({ queryKey: ["contacts"] });
    client.invalidateQueries({ queryKey: ["followup"] });
    client.invalidateQueries({ queryKey: ["smart"] });
  };
  const start = useMutation({
    mutationFn: (data: {
      opportunityId: string;
      contextNote?: string;
      recoverRunId?: string;
      lookupOnly?: boolean;
    }) => activate({ data: { contactId, ...data } }),
    onSuccess: (result) => {
      invalidate();
      setHistoryIssue(undefined);
      setContextNote("");
      toast.success(
        result.status === "recovered"
          ? "Acompanhamento retomado com o contexto disponível."
          : result.status === "existing"
            ? "O acompanhamento já estava armado. A agenda e a contagem foram preservadas."
            : result.status === "adopted"
              ? "Política atual adotada sem zerar contatos ou retomar pausas. A próxima data aparece na ficha."
              : "Acompanhamento armado, sem enviar mensagem agora. A próxima data e o motivo estão na ficha.",
      );
    },
    onError: (e) => toast.error(e.message),
  });
  const change = useMutation({
    mutationFn: (command: "pause" | "resume" | "reschedule" | "end") => {
      const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(at);
      if (command === "reschedule" && !match) throw new Error("Informe data e hora.");
      const date = match
        ? localInstant(
            Number(match[1]),
            Number(match[2]),
            Number(match[3]),
            Number(match[4]),
            Number(match[5]),
          ).toISOString()
        : undefined;
      return control({
        data: { runId: run?.id ?? "", command, ...(command === "reschedule" ? { at: date } : {}) },
      });
    },
    onSuccess: () => {
      invalidate();
      setRescheduling(false);
      toast.success("Acompanhamento atualizado.");
    },
    onError: (e) => toast.error(e.message),
  });
  const settle = useMutation({
    mutationFn: (
      input:
        | { kind: "uncertain"; actionId: string; outcome: "delivered" | "not_delivered" }
        | { kind: "date_review"; commitmentId: string },
    ) =>
      resolve({
        data:
          input.kind === "uncertain"
            ? { ...input, evidence }
            : { ...input, note: evidence || "Revisado" },
      }),
    onSuccess: () => {
      invalidate();
      setEvidence("");
      toast.success("Resolução registrada.");
    },
    onError: (e) => toast.error(e.message),
  });
  const reviewWait = useMutation({
    mutationFn: (data: { commitmentId: string; verdict: "correct" | "not_a_request" }) =>
      reviewWaitCall({ data }),
    onSuccess: (result, input) => {
      invalidate();
      toast.success(
        input.verdict === "correct"
          ? "Espera confirmada."
          : result.nextAt
            ? "Espera descartada. O cliente voltou ao ritmo normal; nada foi enviado."
            : "Espera descartada. Nada foi enviado.",
      );
    },
    onError: (e) => toast.error(e.message),
  });
  const waitSource = query.data?.waitSource ?? null;
  const reviews = query.data?.reviews ?? [];
  const live = run && ["active", "paused"].includes(run.status);
  const needsRecovery =
    run?.status === "active" && run.next_contact_reason === POST_QUOTE_HISTORY_REQUIRED;
  const historyOpportunityId = needsRecovery
    ? run.opportunity_id
    : !live && selectedOpportunity?.id === historyIssue?.opportunityId
      ? selectedOpportunity?.id
      : null;
  const historyRequested =
    historyIssue?.opportunityId === historyOpportunityId &&
    Date.now() - (historyIssue?.requestedAt ?? 0) < 2 * 60_000;
  const historyInput = historyOpportunityId
    ? { opportunityId: historyOpportunityId, ...(needsRecovery ? { recoverRunId: run.id } : {}) }
    : null;
  const status = query.isPending
    ? "Carregando"
    : query.isError
      ? "Indisponível"
      : run?.status === "active"
        ? "Ativo"
        : run?.status === "paused"
          ? isPostQuoteManuallyPaused(run)
            ? "Pausado por você"
            : "Aguardando você"
          : run?.status === "completed"
            ? "Ciclo concluído"
            : run
              ? "Encerrado"
              : "Não ativado";
  const operational = run
    ? postQuoteOperationalView({ run, action, reviews: reviews.length })
    : null;
  const humanHold = Boolean(
    run &&
    run.status === "paused" &&
    run.next_contact_responsible === "human" &&
    !isPostQuoteManuallyPaused(run),
  );
  return (
    <section
      id="pos-cotacao"
      data-post-quote-panel
      tabIndex={-1}
      className="space-y-5 rounded-xl border bg-card p-4 shadow-panel sm:p-5"
      aria-label="Pós-cotação"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-primary">
            Acompanhamento
          </p>
          <h2 className="mt-1 font-display text-lg font-bold">Pós-cotação</h2>
        </div>
        <div className="flex items-center gap-2">
          <Badge
            variant={
              run?.status === "active"
                ? "success"
                : run?.status === "paused"
                  ? "warning"
                  : "outline"
            }
          >
            {status}
          </Badge>
          {run && (
            <span className="numeric text-xs font-semibold text-muted-foreground">
              {run.contacts_done} de 8
            </span>
          )}
        </div>
      </div>
      {query.isError && (
        <p className="text-sm text-destructive">Não foi possível consultar o acompanhamento.</p>
      )}
      {!query.isPending && !query.isError && !live && openOpportunities.length === 0 && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {opportunities.length === 0
              ? "Este cliente ainda não tem cotação cadastrada. Ao ativar, você dá um nome à cotação e ela é criada junto."
              : "As oportunidades deste cliente estão fechadas ou arquivadas. Ao ativar, você registra a nova cotação junto."}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" className="min-h-11" onClick={() => setActivating(true)}>
              <Play className="size-4" />
              Ativar acompanhamento
            </Button>
            {createOpportunityAction ?? (
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={onCreateOpportunity}
              >
                <Plus className="size-4" />
                Nova oportunidade
              </Button>
            )}
          </div>
          <ActivateFollowupDialog
            open={activating}
            onOpenChange={setActivating}
            contactId={contactId}
            conversationId={null}
            preferRoute="post_quote"
          />
        </div>
      )}
      {!query.isPending && !query.isError && !live && openOpportunities.length > 0 && (
        <div className="space-y-4 rounded-lg border bg-muted/30 p-4">
          {openOpportunities.length === 1 && selectedOpportunity && (
            <div>
              <p className="text-xs font-medium text-muted-foreground">Cotação selecionada</p>
              <p className="mt-1 text-sm font-semibold">{selectedOpportunity.title}</p>
            </div>
          )}
          {openOpportunities.length > 1 && (
            <Select
              value={selectedOpportunity?.id ?? ""}
              onValueChange={(value) => {
                setOpportunityId(value);
                setContextNote("");
                setHistoryIssue(undefined);
              }}
            >
              <SelectTrigger aria-label="Oportunidade da cotação" className="w-full">
                <SelectValue placeholder="Oportunidade da cotação" />
              </SelectTrigger>
              <SelectContent>
                {openOpportunities.map((opportunity) => (
                  <SelectItem key={opportunity.id} value={opportunity.id}>
                    {opportunity.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <p className="text-xs leading-relaxed text-muted-foreground">
            Modo automático · aprovações, pausas e pendências continuam valendo.
          </p>
          <div className="rounded-lg border bg-card p-3">
            <p className="text-xs font-medium text-muted-foreground">Primeiro retorno previsto</p>
            {query.data?.activationPlan ? (
              <>
                <p className="mt-1 text-sm font-semibold">
                  {formatDateTime(String(query.data.activationPlan.at))} · São Paulo
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {String(query.data.activationPlan.reason)}
                </p>
              </>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">
                {query.data?.activationPlanError ??
                  "A data será calculada com a conversa e os combinados disponíveis."}
              </p>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              Ativar só arma o acompanhamento; nenhuma mensagem é enviada nesta ação.
            </p>
          </div>
          <details className="rounded-lg border bg-card px-3 py-2 text-sm">
            <summary className="min-h-8 cursor-pointer py-2 font-semibold">
              O que ficou combinado? · opcional
            </summary>
            <label className="block space-y-2 pb-2 pt-3">
              <span className="text-xs text-muted-foreground">
                Registre fatos da cotação ou do atendimento, sem obrigatoriedade por falta de
                histórico
              </span>
              <Textarea
                value={contextNote}
                onChange={(e) => setContextNote(e.target.value)}
                maxLength={POST_QUOTE_NOTE_MAX}
                placeholder="Ex.: opções enviadas e última resposta"
              />
            </label>
          </details>
          <p className="text-xs text-muted-foreground">
            Histórico parcial não impede acompanhamento neutro. A data será confirmada após ativar.
          </p>
          <Button
            className="min-h-11 w-full sm:w-auto"
            disabled={
              start.isPending ||
              !selectedOpportunity ||
              Boolean(historyInput) ||
              Boolean(query.data?.activationPlanError)
            }
            onClick={() =>
              selectedOpportunity &&
              start.mutate({
                opportunityId: selectedOpportunity.id,
                ...(contextNote.trim().length >= POST_QUOTE_NOTE_MIN
                  ? { contextNote: contextNote.trim() }
                  : {}),
              })
            }
          >
            <Play className="size-4" />
            Ativar pós-cotação
          </Button>
        </div>
      )}
      {start.isError && (
        <p role="alert" className="text-sm text-destructive">
          {start.error.message}
        </p>
      )}
      {change.isError && (
        <p role="alert" className="text-sm text-destructive">
          {change.error.message}
        </p>
      )}
      {historyInput && (
        <div
          className="space-y-3 rounded-md border p-3 text-sm"
          role="group"
          aria-label="Recuperar contexto da cotação"
        >
          <p role="status" className="font-medium">
            {historyRequested
              ? "Solicitamos o histórico ao celular. Abra o WhatsApp no aparelho e confira novamente em instantes."
              : historyIssue?.unavailable
                ? "O WhatsApp não disponibilizou o histórico agora."
                : "O histórico disponível ainda não traz a cotação."}
          </p>
          <Button
            variant="outline"
            disabled={start.isPending}
            onClick={() => start.mutate({ ...historyInput, lookupOnly: historyRequested })}
          >
            {historyRequested ? "Verificar histórico" : "Retomar com o contexto disponível"}
          </Button>
          <label className="block space-y-2">
            <span>Resumo desta cotação</span>
            <Textarea
              value={contextNote}
              onChange={(event) => setContextNote(event.target.value)}
              maxLength={POST_QUOTE_NOTE_MAX}
              placeholder="Quais opções você enviou, qual foi a última resposta e o que ficou combinado?"
            />
          </label>
          <p className="text-muted-foreground">
            O resumo é opcional. Sem histórico completo, o agente usa mensagens neutras e respeita
            os compromissos registrados.
          </p>
          <Button
            disabled={start.isPending || contextNote.trim().length < POST_QUOTE_NOTE_MIN}
            onClick={() => start.mutate({ ...historyInput, contextNote: contextNote.trim() })}
          >
            {needsRecovery ? "Salvar resumo e reavaliar" : "Ativar com resumo"}
          </Button>
        </div>
      )}
      {run && operational && (
        <div className="grid gap-4 rounded-lg border bg-muted/30 p-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs font-medium text-muted-foreground">Próxima ação</p>
            <p className="mt-1 font-semibold">
              {needsRecovery ? "Reavaliar com o contexto disponível" : operational.nextAction}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-muted-foreground">Quando · São Paulo</p>
            <p className="mt-1 font-semibold">
              {operational.nextAt ? formatDateTime(operational.nextAt) : "Sem data programada"}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">Responsável</p>
            <p>{operational.responsible}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Último contato aceito</p>
            <p>
              {operational.lastAcceptedAt
                ? formatDateTime(operational.lastAcceptedAt)
                : "Nenhum contato aceito neste ciclo"}
            </p>
          </div>
          <div className="sm:col-span-2">
            <p className="text-muted-foreground">Motivo da espera</p>
            <p>{operational.reason}</p>
          </div>
          {action?.content && (
            <div className="sm:col-span-2">
              <p className="mb-2 text-xs font-medium text-muted-foreground">
                Rascunho · sujeito à conferência antes do envio
              </p>
              <p className="whitespace-pre-wrap border-l-2 pl-3">{action.content}</p>
            </div>
          )}
        </div>
      )}
      {live && waitSource ? (
        <div className="space-y-2 border-l-2 pl-3 text-sm">
          <p className="font-medium">
            Aguardando até {formatDateTime(waitSource.until)} por algo que o cliente disse
          </p>
          <p className="text-muted-foreground">
            {waitSource.excerpt
              ? `“${waitSource.excerpt}”${waitSource.saidAt ? ` · ${formatDateTime(waitSource.saidAt)}` : ""}`
              : waitSource.description}
          </p>
          {waitSource.confirmed ? (
            <p className="text-xs text-muted-foreground">Leitura confirmada por você.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                className="min-h-11"
                disabled={reviewWait.isPending}
                onClick={() =>
                  reviewWait.mutate({ commitmentId: waitSource.commitmentId, verdict: "correct" })
                }
              >
                Está certo
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="min-h-11"
                disabled={reviewWait.isPending}
                onClick={() =>
                  reviewWait.mutate({
                    commitmentId: waitSource.commitmentId,
                    verdict: "not_a_request",
                  })
                }
              >
                Não foi isso
              </Button>
            </div>
          )}
        </div>
      ) : null}
      {reviews.map((r) => (
        <div
          key={r.id}
          role="alert"
          className="space-y-2 border-l-2 border-destructive pl-3 text-sm"
        >
          <p className="font-medium">Bloqueado · revisão de data</p>
          <p>{r.description}</p>
          <p className="text-muted-foreground">
            Nada será enviado até você revisar. Depois, use Reagendar para definir o próximo
            contato.
          </p>
          <Button
            size="sm"
            variant="outline"
            disabled={settle.isPending}
            onClick={() => settle.mutate({ kind: "date_review", commitmentId: r.id })}
          >
            Marcar como revisado
          </Button>
        </div>
      ))}
      {action?.send_state === "uncertain" && (
        <div role="alert" className="space-y-2 border-l-2 border-destructive pl-3 text-sm">
          <p className="font-medium">Envio sem confirmação · reenvio suspenso</p>
          <p className="text-muted-foreground">
            Abra o WhatsApp do número conectado, entre na conversa deste cliente e confira se a
            mensagem acima aparece como enviada
            {action.send_started_at
              ? ` por volta de ${formatDateTime(action.send_started_at)}`
              : ""}
            . Descreva o que você viu; sem isso a tentativa continua bloqueada.
          </p>
          <Input
            aria-label="O que você verificou"
            placeholder="Ex.: vi a mensagem com dois tiques às 10h02"
            value={evidence}
            onChange={(e) => setEvidence(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={settle.isPending}
              onClick={() =>
                settle.mutate({ kind: "uncertain", actionId: action.id, outcome: "delivered" })
              }
            >
              Vejo a mensagem como enviada
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={settle.isPending}
              onClick={() =>
                settle.mutate({ kind: "uncertain", actionId: action.id, outcome: "not_delivered" })
              }
            >
              Não chegou
            </Button>
          </div>
        </div>
      )}
      {live && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" disabled={change.isPending} className="min-h-11">
              <Ellipsis className="size-4" /> Opções do acompanhamento
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem
              disabled={humanHold}
              onSelect={() => change.mutate(run.status === "paused" ? "resume" : "pause")}
            >
              <Pause className="size-4" />
              {humanHold
                ? "Resolva a pendência para retomar"
                : run.status === "paused"
                  ? "Solicitar retomada"
                  : "Pausar"}
            </DropdownMenuItem>
            <DropdownMenuItem disabled={humanHold} onSelect={() => setRescheduling(true)}>
              <CalendarClock className="size-4" />
              {humanHold ? "Reagendar após resolver" : "Reagendar"}
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                if (window.confirm("Encerrar este ciclo e preservar o histórico?"))
                  change.mutate("end");
              }}
            >
              <Square className="size-4" />
              Encerrar
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      {rescheduling && (
        <div className="flex flex-wrap gap-2">
          <Input
            aria-label="Nova data e hora em São Paulo"
            type="datetime-local"
            className="w-full min-w-0"
            value={at}
            onChange={(e) => setAt(e.target.value)}
          />
          <Button disabled={change.isPending} onClick={() => change.mutate("reschedule")}>
            Confirmar horário
          </Button>
        </div>
      )}
    </section>
  );
}

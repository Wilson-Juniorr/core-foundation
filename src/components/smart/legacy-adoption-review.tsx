import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { ErrorState, LoadingState } from "@/components/states";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatDateTime } from "@/lib/domain/datetime";
import { adoptLegacyRunFn, listLegacyAdoptionFn } from "@/lib/post-quote.functions";
import type { LegacyAdoptionCandidate } from "@/lib/smart/post-quote-adoption.server";

const legacyAdoptionKey = ["post-quote", "legacy-adoption"] as const;

/**
 * Aviso em Hoje + conferência dos acompanhamentos que ainda rodam no agente
 * antigo. A troca é confirmada cliente a cliente e nunca envia mensagem.
 */
export function LegacyAdoptionReview() {
  const list = useServerFn(listLegacyAdoptionFn);
  const query = useQuery({ queryKey: legacyAdoptionKey, queryFn: () => list() });
  const [open, setOpen] = useState(false);
  const count = query.data?.candidates.length ?? 0;
  if (!open && count === 0) return null;
  return (
    <>
      {count > 0 ? (
        <section
          aria-label="Acompanhamentos no agente antigo"
          className="mb-5 grid gap-3 rounded-xl border border-warning/40 bg-warning/10 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-5"
        >
          <div className="flex min-w-0 items-start gap-3">
            <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0 text-warning-foreground" />
            <div className="min-w-0">
              <h2 className="font-display text-[15px] font-bold">
                {count === 1
                  ? "1 cliente ainda está no agente antigo"
                  : `${count} clientes ainda estão no agente antigo`}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Eles não seguem o ritmo do pós-cotação (até 8 contatos, próximo dia útil às 10h).
                Confira a próxima data de cada um antes de trocar. Nada é enviado na troca.
              </p>
            </div>
          </div>
          <Button className="min-h-11" onClick={() => setOpen(true)}>
            Conferir acompanhamentos antigos
          </Button>
        </section>
      ) : null}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Trazer para o ritmo do pós-cotação</DialogTitle>
            <DialogDescription>
              Cada cliente mantém os contatos que já recebeu. Mensagens preparadas pelo agente
              antigo são descartadas e refeitas na data prevista. Nenhuma mensagem é enviada agora.
            </DialogDescription>
          </DialogHeader>
          {query.isPending ? (
            <LoadingState rows={3} />
          ) : query.isError ? (
            <ErrorState
              title="A conferência não pôde ser carregada"
              description="Nada foi alterado. Tente novamente."
              onRetry={() => void query.refetch()}
            />
          ) : (
            <ReviewList
              candidates={query.data.candidates}
              stages={query.data.stages}
              onClose={() => setOpen(false)}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function ReviewList({
  candidates,
  stages,
  onClose,
}: {
  candidates: LegacyAdoptionCandidate[];
  stages: { id: string; name: string }[];
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const adopt = useServerFn(adoptLegacyRunFn);
  // Já vem na etapa de cotação enviada (ou na primeira do funil); pode ser trocada.
  const [stageId, setStageId] = useState<string | null>(
    () =>
      (stages.find((stage) => /cota[cç][aã]o\s+enviada/i.test(stage.name)) ?? stages[0])?.id ??
      null,
  );
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState<Record<string, string>>({});

  const opportunityFor = (candidate: LegacyAdoptionCandidate) =>
    chosen[candidate.runId] ?? candidate.opportunityId;
  const waitingOn = (candidate: LegacyAdoptionCandidate): string | null => {
    if (candidate.blocker) return candidate.blocker;
    if (opportunityFor(candidate)) return null;
    if (candidate.opportunities.length > 1) return "Escolha qual cotação acompanhar.";
    return stageId ? null : "Escolha acima a etapa onde a cotação será registrada.";
  };

  const mutation = useMutation({
    mutationFn: async (targets: LegacyAdoptionCandidate[]) => {
      let moved = 0;
      // Um por vez: cada troca é conferida e gravada sozinha.
      for (const candidate of targets) {
        const result = await adopt({
          data: {
            runId: candidate.runId,
            opportunityId: opportunityFor(candidate),
            stageId: opportunityFor(candidate) ? null : stageId,
          },
        });
        if (result.ok) {
          moved += 1;
          setDone((current) => ({ ...current, [candidate.runId]: result.nextAt }));
          setErrors(({ [candidate.runId]: _removed, ...rest }) => rest);
        } else setErrors((current) => ({ ...current, [candidate.runId]: result.error }));
      }
      return moved;
    },
    onSuccess: (moved) => {
      if (moved > 0)
        toast.success(
          moved === 1
            ? "1 cliente passou ao ritmo do pós-cotação. Nada foi enviado."
            : `${moved} clientes passaram ao ritmo do pós-cotação. Nada foi enviado.`,
        );
      void queryClient.invalidateQueries();
    },
    onError: () => toast.error("A troca não foi concluída. Atualize e confira a lista."),
  });

  const pending = candidates.filter((candidate) => !done[candidate.runId]);
  const ready = pending.filter((candidate) => waitingOn(candidate) === null);
  const needsStage = pending.some(
    (candidate) => !candidate.blocker && candidate.opportunities.length === 0,
  );

  if (candidates.length === 0)
    return (
      <div className="space-y-4">
        <p className="flex items-center gap-2 text-sm">
          <CheckCircle2 aria-hidden className="size-4 text-success" />
          Nenhum cliente está no agente antigo.
        </p>
        <Button variant="outline" className="min-h-11" onClick={onClose}>
          Fechar
        </Button>
      </div>
    );

  return (
    <div className="space-y-4">
      {needsStage ? (
        <div className="grid gap-1.5 rounded-lg border bg-muted/40 p-3">
          <Label htmlFor="legacy-adoption-stage">
            Etapa das cotações que ainda não estão registradas
          </Label>
          <Select value={stageId ?? ""} onValueChange={setStageId}>
            <SelectTrigger id="legacy-adoption-stage" className="min-h-11 bg-background">
              <SelectValue placeholder="Escolha a etapa do funil" />
            </SelectTrigger>
            <SelectContent>
              {stages.map((stage) => (
                <SelectItem key={stage.id} value={stage.id}>
                  {stage.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            O pós-cotação acompanha uma cotação. Para quem não tem uma aberta, é criada uma
            oportunidade “Cotação” nesta etapa quando você confirma a troca.
          </p>
        </div>
      ) : null}
      <ul className="divide-y rounded-lg border">
        {candidates.map((candidate) => {
          const blocked = waitingOn(candidate);
          const movedTo = done[candidate.runId];
          const error = errors[candidate.runId];
          return (
            <li key={candidate.runId} className="grid gap-3 p-4">
              <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                <div className="min-w-0">
                  <Link
                    to="/clientes/$contactId"
                    params={{ contactId: candidate.contactId }}
                    className="font-display text-[15px] font-bold hover:text-primary hover:underline"
                  >
                    {candidate.contactName}
                  </Link>
                  <dl className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-xs text-muted-foreground">Hoje, no agente antigo</dt>
                      <dd>
                        {candidate.currentNextAt
                          ? `Próxima análise ${formatDateTime(candidate.currentNextAt)}`
                          : "Parado, aguardando você"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">No ritmo do pós-cotação</dt>
                      <dd className="font-semibold">
                        {movedTo
                          ? `Próximo contato ${formatDateTime(movedTo)}`
                          : candidate.nextAt
                            ? `Contato ${candidate.contactsDone + 1} de 8 · ${formatDateTime(candidate.nextAt)}`
                            : "Sem data prevista"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Contatos já entregues</dt>
                      <dd>
                        {candidate.contactsDone}
                        {candidate.lastContactAt
                          ? ` · último ${formatDateTime(candidate.lastContactAt)}`
                          : ""}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Quem age</dt>
                      <dd>
                        {candidate.responsible === "human"
                          ? "Você"
                          : candidate.responsible === "system"
                            ? "Agente"
                            : "—"}
                        {candidate.nextReason ? ` · ${candidate.nextReason}` : ""}
                      </dd>
                    </div>
                  </dl>
                </div>
                {movedTo ? (
                  <p className="flex items-center gap-1.5 text-sm font-medium text-success">
                    <CheckCircle2 aria-hidden className="size-4" /> Trocado
                  </p>
                ) : (
                  <Button
                    variant="outline"
                    className="min-h-11"
                    disabled={blocked !== null || mutation.isPending}
                    onClick={() => mutation.mutate([candidate])}
                  >
                    {mutation.isPending ? (
                      <Loader2 aria-hidden className="size-4 animate-spin" />
                    ) : null}
                    Trocar este cliente
                  </Button>
                )}
              </div>
              {candidate.droppedWait ? (
                <p className="rounded-md bg-muted/50 px-3 py-2 text-xs leading-relaxed">
                  A espera até {formatDateTime(candidate.droppedWait.until)} veio desta frase, que
                  não pedia retorno: “{candidate.droppedWait.excerpt}”. Ela deixa de segurar a
                  agenda.
                </p>
              ) : null}
              {candidate.discardedDrafts > 0 && !movedTo ? (
                <p className="text-xs text-muted-foreground">
                  {candidate.discardedDrafts} mensagem(ns) preparada(s) pelo agente antigo serão
                  descartadas, sem envio.
                </p>
              ) : null}
              {!movedTo && !candidate.blocker && candidate.opportunities.length > 1 ? (
                <div className="grid gap-1.5">
                  <Label htmlFor={`legacy-opportunity-${candidate.runId}`}>
                    Cotação a acompanhar
                  </Label>
                  <Select
                    value={opportunityFor(candidate) ?? ""}
                    onValueChange={(value) =>
                      setChosen((current) => ({ ...current, [candidate.runId]: value }))
                    }
                  >
                    <SelectTrigger
                      id={`legacy-opportunity-${candidate.runId}`}
                      className="min-h-11"
                    >
                      <SelectValue placeholder="Escolha a oportunidade" />
                    </SelectTrigger>
                    <SelectContent>
                      {candidate.opportunities.map((opportunity) => (
                        <SelectItem key={opportunity.id} value={opportunity.id}>
                          {opportunity.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}
              {!movedTo && (error ?? blocked) ? (
                <p role={error ? "alert" : undefined} className="text-sm text-muted-foreground">
                  {error ?? blocked}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Clientes de antes de dezembro e os pausados por você não aparecem aqui e ficam como estão.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" className="min-h-11" onClick={onClose}>
            Fechar
          </Button>
          <Button
            className="min-h-11"
            disabled={ready.length === 0 || mutation.isPending}
            onClick={() => mutation.mutate(ready)}
          >
            {mutation.isPending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
            {ready.length > 1 ? `Trocar os ${ready.length} prontos` : "Trocar o que está pronto"}
          </Button>
        </div>
      </div>
    </div>
  );
}

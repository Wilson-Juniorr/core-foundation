import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { ErrorState, LoadingState } from "@/components/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/lib/domain/datetime";
import { activateFollowupFn } from "@/lib/followup.functions";
import { activationContextQuery, flowPreviewQuery, followupKeys } from "@/lib/followup.queries";
import {
  QUOTE_TITLE_MAX,
  activationSubmitBlocker,
  defaultActivationOption,
  defaultQuoteTitle,
  liveRunConflictMessage,
  liveRunLabel,
  type ActivationRoute,
} from "@/lib/followup/activation";
import type { ActivationResult } from "@/lib/followup/activation.server";
import { ACTION_TYPE_LABELS } from "@/lib/followup/labels";
import { smartKeys } from "@/lib/smart.queries";
import { attentionKeys } from "@/lib/attention.queries";

/**
 * Entrada comum para todos os fluxos ativos (etapas fixas, inteligentes e
 * pós-cotação). O servidor decide a rota pelo tipo/política do fluxo; nada é
 * enviado ao ativar.
 */
export function ActivateFollowupDialog({
  open,
  onOpenChange,
  contactId,
  conversationId,
  opportunityId: preferredOpportunityId = null,
  preferRoute = null,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contactId: string;
  conversationId: string | null;
  opportunityId?: string | null;
  /** A tela de origem já diz qual acompanhamento a pessoa pediu (ex.: cartão do pós-cotação). */
  preferRoute?: ActivationRoute | null;
}) {
  const queryClient = useQueryClient();
  const activate = useServerFn(activateFollowupFn);
  const context = useQuery({ ...activationContextQuery(contactId, conversationId), enabled: open });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [opportunityId, setOpportunityId] = useState<string | null>(null);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [note, setNote] = useState("");
  const [quoteTitle, setQuoteTitle] = useState<string | null>(null);
  const [result, setResult] = useState<ActivationResult | null>(null);

  const data = context.data;
  const options = data?.options ?? [];
  const option = options.find((candidate) => candidate.id === selectedId) ?? null;
  const openOpportunities = useMemo(() => data?.openOpportunities ?? [], [data]);

  useEffect(() => {
    if (!open) {
      setSelectedId(null);
      setOpportunityId(null);
      setConfirmReplace(false);
      setNote("");
      setQuoteTitle(null);
      setResult(null);
      mutation.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset só ao fechar
  }, [open]);

  // Uma única opção disponível vem pré-selecionada; várias exigem escolha.
  useEffect(() => {
    if (open && data && selectedId === null) {
      setSelectedId(defaultActivationOption(data.options, preferRoute)?.id ?? null);
    }
  }, [open, data, selectedId, preferRoute]);

  // Uma oportunidade aberta é pré-selecionada; várias exigem escolha explícita.
  useEffect(() => {
    if (!option?.needsOpportunity || opportunityId) return;
    if (option.alreadyActive && data?.live?.opportunity_id) {
      setOpportunityId(data.live.opportunity_id);
      return;
    }
    const preferred = openOpportunities.find((row) => row.id === preferredOpportunityId);
    const only = openOpportunities.length === 1 ? openOpportunities[0] : undefined;
    const pick = preferred ?? only;
    if (pick) setOpportunityId(pick.id);
  }, [option, opportunityId, openOpportunities, preferredOpportunityId, data?.live]);

  const preview = useQuery({
    ...flowPreviewQuery(option?.route === "classic" && option.available ? option.id : null),
    enabled: open && option?.route === "classic" && option.available && !option.alreadyActive,
  });

  const mutation = useMutation({
    mutationFn: () => {
      if (!option) throw new Error("Escolha um fluxo para continuar.");
      return activate({
        data: {
          flowId: option.id,
          contactId,
          conversationId,
          opportunityId: option.createsOpportunity
            ? null
            : option.needsOpportunity
              ? opportunityId
              : (preferredOpportunityId ?? null),
          newOpportunityTitle: option.createsOpportunity ? newOpportunityTitle.trim() : null,
          replaceClassic: Boolean(option.replacesClassic) && confirmReplace,
          contextNote: option.route === "post_quote" && note.trim() ? note.trim() : null,
        },
      });
    },
    onSuccess: async (activation) => {
      setResult(activation);
      toast.success(
        activation.existing ? "Acompanhamento já estava ativo." : "Acompanhamento ativado.",
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: followupKeys.root }),
        queryClient.invalidateQueries({ queryKey: smartKeys.root }),
        queryClient.invalidateQueries({ queryKey: ["post-quote"] }),
        queryClient.invalidateQueries({ queryKey: attentionKeys.root }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
        queryClient.invalidateQueries({ queryKey: ["contacts"] }),
        queryClient.invalidateQueries({ queryKey: ["opportunities"] }),
      ]);
    },
    onError: async (error) => {
      toast.error(error instanceof Error ? error.message : "Não foi possível ativar.");
      // A situação pode ter mudado (outro ciclo, fluxo desativado): relê a verdade do servidor.
      await context.refetch();
    },
  });

  const newOpportunityTitle = quoteTitle ?? defaultQuoteTitle(data?.contactName);
  const blocker = data
    ? activationSubmitBlocker({
        option,
        canContact: data.canContact,
        contactBlockedReason: data.contactBlockedReason,
        opportunityId,
        newOpportunityTitle,
        confirmReplace,
        pending: mutation.isPending,
      })
    : null;
  const noteLength = note.trim().length;
  const noteInvalid = option?.route === "post_quote" && noteLength > 0 && noteLength < 20;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Ativar acompanhamento</DialogTitle>
          <DialogDescription>
            A inscrição fica registrada agora. O primeiro envio segue as regras do fluxo e o horário
            permitido; nada é enviado ao ativar.
          </DialogDescription>
        </DialogHeader>

        {result ? (
          <ActivationDone result={result} />
        ) : context.isPending || (context.isFetching && !mutation.isPending) ? (
          <div role="status" aria-label="Carregando fluxos">
            <LoadingState rows={3} />
          </div>
        ) : context.isError ? (
          <ErrorState
            title="Não foi possível carregar os fluxos"
            description={
              context.error instanceof Error
                ? context.error.message
                : "Verifique sua conexão e tente novamente."
            }
            onRetry={() => void context.refetch()}
          />
        ) : options.length === 0 ? (
          <div className="rounded-lg border border-dashed p-4 text-sm">
            <p className="font-medium">Nenhum fluxo ativo</p>
            <p className="mt-1 text-muted-foreground">
              Ative ou crie um fluxo em Follow-ups para acompanhar este cliente.
            </p>
            <Button asChild variant="outline" size="sm" className="mt-3 min-h-11">
              <Link to="/followups" onClick={() => onOpenChange(false)}>
                Abrir Follow-ups
              </Link>
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            {data?.contactBlockedReason ? (
              <p role="alert" className="rounded-md border border-destructive/40 p-3 text-sm">
                {data.contactBlockedReason}
              </p>
            ) : !data?.canContact ? (
              <p role="alert" className="rounded-md border p-3 text-sm">
                Este cliente não tem telefone válido nem conversa. Cadastre o número com DDD para
                acompanhar pelo WhatsApp.
              </p>
            ) : null}

            {data?.live && options.some((candidate) => candidate.blockedByLive) ? (
              <p role="status" className="rounded-md border p-3 text-sm">
                {liveRunConflictMessage(data.live)}
              </p>
            ) : data?.live ? (
              <p className="text-sm text-muted-foreground">
                Em andamento neste cliente: {liveRunLabel(data.live)}.
              </p>
            ) : null}

            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm font-medium">Fluxo</legend>
              <RadioGroup
                value={selectedId ?? ""}
                onValueChange={(value) => {
                  mutation.reset();
                  setSelectedId(value);
                  setOpportunityId(null);
                  setConfirmReplace(false);
                }}
                aria-label="Fluxo"
              >
                {options.map((candidate) => {
                  const itemId = `activation-flow-${candidate.id}`;
                  return (
                    <div
                      key={candidate.id}
                      className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 rounded-lg border p-3 data-[selected=true]:border-primary"
                      data-selected={candidate.id === selectedId}
                    >
                      <RadioGroupItem
                        id={itemId}
                        value={candidate.id}
                        disabled={!candidate.available}
                        className="mt-1"
                        aria-describedby={`${itemId}-detail`}
                      />
                      <div className="min-w-0">
                        <Label htmlFor={itemId} className="flex flex-wrap items-center gap-2">
                          <span className="min-w-0 break-words">{candidate.name}</span>
                          <Badge variant="outline">{candidate.detail}</Badge>
                        </Label>
                        <div id={`${itemId}-detail`} className="mt-1 text-xs text-muted-foreground">
                          {candidate.blockedByLive && data?.live ? (
                            <p>Indisponível enquanto {liveRunLabel(data.live)} estiver ativo.</p>
                          ) : candidate.blockedReason ? (
                            <p>Indisponível: {candidate.blockedReason}</p>
                          ) : candidate.alreadyActive ? (
                            <p>
                              Já está ativo. Confirmar mostra a agenda atual, sem criar outro ciclo.
                            </p>
                          ) : candidate.description ? (
                            <p className="line-clamp-2">{candidate.description}</p>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </RadioGroup>
            </fieldset>

            {option?.available && option.route === "classic" && !option.alreadyActive ? (
              <div className="rounded-md bg-muted/50 p-3 text-sm">
                {preview.isPending ? (
                  <p className="text-muted-foreground">Calculando o primeiro envio…</p>
                ) : preview.data ? (
                  <p>
                    Primeira ação: {ACTION_TYPE_LABELS[preview.data.first_action_type]} por volta de{" "}
                    {formatDateTime(preview.data.first_action_at)}. Respostas anteriores à ativação
                    não interrompem o fluxo.
                  </p>
                ) : (
                  <p className="text-muted-foreground">O horário exato aparece após ativar.</p>
                )}
              </div>
            ) : null}

            {option?.available && option.route === "smart" && !option.alreadyActive ? (
              <p className="rounded-md bg-muted/50 p-3 text-sm">
                A IA analisa a conversa no próximo ciclo e só escreve a mensagem nessa hora,
                respeitando o intervalo da conversa recente e o horário permitido.
              </p>
            ) : null}

            {option?.replacesClassic ? (
              <div className="flex items-start gap-3 rounded-md border p-3">
                <Checkbox
                  id="activation-replace"
                  checked={confirmReplace}
                  onCheckedChange={(value) => setConfirmReplace(value === true)}
                  className="mt-0.5"
                />
                <Label htmlFor="activation-replace" className="text-sm leading-snug font-normal">
                  Encerrar {liveRunLabel(option.replacesClassic)} e iniciar este fluxo
                </Label>
              </div>
            ) : null}

            {option?.available && option.needsOpportunity && !option.alreadyActive ? (
              <div className="space-y-3">
                {option.createsOpportunity ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="activation-quote-title">Nome da cotação</Label>
                    <Input
                      id="activation-quote-title"
                      className="min-h-11"
                      value={newOpportunityTitle}
                      maxLength={QUOTE_TITLE_MAX}
                      onChange={(event) => setQuoteTitle(event.target.value)}
                      aria-describedby="activation-quote-title-help"
                    />
                    <p id="activation-quote-title-help" className="text-xs text-muted-foreground">
                      Este cliente ainda não tem cotação cadastrada. Ela é criada junto com a
                      ativação e aparece no seu funil.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Label htmlFor="activation-opportunity">Oportunidade (cotação)</Label>
                    <Select value={opportunityId ?? ""} onValueChange={setOpportunityId}>
                      <SelectTrigger id="activation-opportunity" className="min-h-11">
                        <SelectValue placeholder="Escolha a cotação" />
                      </SelectTrigger>
                      <SelectContent>
                        {openOpportunities.map((row) => (
                          <SelectItem key={row.id} value={row.id}>
                            {row.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="activation-note">O que ficou combinado? (opcional)</Label>
                  <Textarea
                    id="activation-note"
                    value={note}
                    maxLength={1500}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder="Ex.: enviei duas opções por ligação; ela vai ver com o marido."
                    aria-invalid={noteInvalid}
                    aria-describedby="activation-note-help"
                  />
                  <p id="activation-note-help" className="text-xs text-muted-foreground">
                    {noteInvalid
                      ? "Escreva pelo menos 20 caracteres ou deixe em branco."
                      : "Sem histórico, o acompanhamento usa um texto neutro e só o que você registrar."}
                  </p>
                </div>
              </div>
            ) : null}

            {data?.pendingHumanItem && option?.available ? (
              <p className="text-sm text-muted-foreground">
                Fica registrado agora; o envio espera você resolver: {data.pendingHumanItem}.
              </p>
            ) : null}

            {mutation.isError ? (
              <p role="alert" className="rounded-md border border-destructive/40 p-3 text-sm">
                Não foi ativado:{" "}
                {mutation.error instanceof Error ? mutation.error.message : "tente novamente."}
              </p>
            ) : null}

            {blocker && !mutation.isPending && options.some((candidate) => candidate.available) ? (
              <p className="text-xs text-muted-foreground" aria-live="polite">
                {blocker}
              </p>
            ) : null}
          </div>
        )}

        <DialogFooter className="gap-2">
          {result ? (
            <Button className="min-h-11" onClick={() => onOpenChange(false)}>
              Fechar
            </Button>
          ) : (
            <>
              <Button variant="ghost" className="min-h-11" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button
                className="min-h-11"
                onClick={() => mutation.mutate()}
                disabled={!data || blocker !== null || noteInvalid || mutation.isPending}
              >
                {mutation.isPending && <Loader2 className="size-4 animate-spin" />}
                {option?.alreadyActive ? "Ver agenda atual" : "Ativar acompanhamento"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ActivationDone({ result }: { result: ActivationResult }) {
  return (
    <div role="status" className="space-y-2 rounded-lg border p-4 text-sm">
      <p className="flex items-center gap-2 font-medium">
        <CheckCircle2 className="size-4 text-primary" aria-hidden />
        {result.existing
          ? "Já estava ativo — agenda mantida, nenhum ciclo novo"
          : result.status === "paused"
            ? "Registrado em espera"
            : "Acompanhamento ativo"}
      </p>
      <p>
        {result.nextLabel}:{" "}
        <strong>{result.nextAt ? formatDateTime(result.nextAt) : "a definir pelo fluxo"}</strong>
      </p>
      {result.nextReason ? <p className="text-muted-foreground">{result.nextReason}</p> : null}
      <p className="text-muted-foreground">
        Quem age: {result.responsible === "human" ? "você" : "o acompanhamento automático"}. Nenhuma
        mensagem foi enviada agora.
      </p>
    </div>
  );
}

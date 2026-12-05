import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { startFollowupFlow } from "@/lib/followup.functions";
import { flowPreviewQuery, flowsQuery, followupKeys } from "@/lib/followup.queries";
import { ACTION_TYPE_LABELS } from "@/lib/followup/labels";
import { isSendablePhone } from "@/lib/domain/phone";
import { contactSignalsQuery } from "@/lib/crm.queries";
import { formatRelative } from "@/lib/domain/datetime";
import { activeClassicFlows, canStartClassicFlow } from "@/lib/followup/classic-start";

export function StartFollowupDialog({
  open,
  onOpenChange,
  contactId,
  conversationId,
  contactPhone,
  opportunityId,
  hasActiveRun,
  hasProtectedRun = false,
  onPostQuote,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contactId: string;
  conversationId: string | null;
  /** Telefone do cliente: permite iniciar antes da primeira conversa. */
  contactPhone?: string | null;
  opportunityId?: string | null;
  hasActiveRun: boolean;
  hasProtectedRun?: boolean;
  onPostQuote?: () => void;
}) {
  const queryClient = useQueryClient();
  const flows = useQuery({ ...flowsQuery(), enabled: open });
  const navigatingToPostQuote = useRef(false);
  const [flowId, setFlowId] = useState<string | null>(null);
  const preview = useQuery({ ...flowPreviewQuery(flowId), enabled: open && Boolean(flowId) });
  const signals = useQuery({ ...contactSignalsQuery([contactId]), enabled: open });
  const lastInboundAt = signals.data?.[0]?.last_inbound_at ?? null;
  // Informação factual; recência não é condição de habilitação da inscrição.
  const repliedRecently = lastInboundAt
    ? Date.now() - new Date(lastInboundAt).getTime() < 3 * 24 * 60 * 60 * 1000
    : false;

  const phoneUsable = isSendablePhone(contactPhone);
  const willCreateConversation = !conversationId && phoneUsable;
  const canStart = Boolean(conversationId) || phoneUsable;

  useEffect(() => {
    if (!open) setFlowId(null);
  }, [open]);

  const activeFlows = activeClassicFlows(flows.isError ? [] : (flows.data ?? []));
  const selectedFlow = activeFlows.find((flow) => flow.id === flowId);
  const startMutation = useMutation({
    mutationFn: () => {
      if (!selectedFlow || !canStart || hasProtectedRun)
        throw new Error("Selecione um fluxo clássico disponível para continuar.");
      return startFollowupFlow({
        data: {
          flowId: selectedFlow.id,
          contactId,
          conversationId: conversationId ?? null,
          opportunityId: opportunityId ?? null,
          replaceExisting: hasActiveRun,
        },
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: followupKeys.root });
      toast.success("Follow-up iniciado.");
      onOpenChange(false);
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "Não foi possível iniciar o follow-up."),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          if (navigatingToPostQuote.current && onPostQuote) {
            event.preventDefault();
            navigatingToPostQuote.current = false;
            onPostQuote();
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>Outros fluxos · etapas fixas</DialogTitle>
          <DialogDescription>
            {canStart
              ? "Fluxos clássicos com etapas definidas. Para acompanhar uma cotação, use a ativação de pós-cotação."
              : "Este cliente não tem telefone válido cadastrado. Adicione o número com DDD para iniciar pelo WhatsApp."}
          </DialogDescription>
        </DialogHeader>

        {onPostQuote ? (
          <Button
            variant="outline"
            onClick={() => {
              navigatingToPostQuote.current = true;
              onOpenChange(false);
            }}
          >
            Ir para ativação de pós-cotação
          </Button>
        ) : (
          <Button asChild variant="outline">
            <Link
              to="/clientes/$contactId"
              params={{ contactId }}
              search={{ aba: "acompanhamento" }}
              hash="pos-cotacao"
              onClick={() => onOpenChange(false)}
            >
              Ir para ativação de pós-cotação
            </Link>
          </Button>
        )}

        {canStart && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="classic-flow">Fluxo clássico</Label>
              <Select value={flowId ?? ""} onValueChange={setFlowId}>
                <SelectTrigger
                  id="classic-flow"
                  disabled={flows.isPending || flows.isError || activeFlows.length === 0}
                  aria-describedby="classic-flow-help"
                >
                  <SelectValue placeholder="Selecione um fluxo ativo" />
                </SelectTrigger>
                <SelectContent>
                  {activeFlows.map((flow) => (
                    <SelectItem key={flow.id} value={flow.id}>
                      {flow.name} · {flow.step_count} etapa(s)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div
                id="classic-flow-help"
                className="text-xs text-muted-foreground"
                aria-live="polite"
              >
                {flows.isPending ? (
                  <p>Carregando fluxos…</p>
                ) : flows.isError ? (
                  <div role="alert" className="space-y-2">
                    <p>Não foi possível carregar os fluxos.</p>
                    <Button variant="outline" size="sm" onClick={() => flows.refetch()}>
                      Tentar novamente
                    </Button>
                  </div>
                ) : activeFlows.length === 0 ? (
                  <p>Nenhum fluxo clássico ativo. Gerencie os fluxos em Follow-ups.</p>
                ) : !selectedFlow ? (
                  <p>Selecione um fluxo para continuar.</p>
                ) : null}
              </div>
            </div>

            {willCreateConversation && (
              <p className="text-muted-foreground text-xs">
                Uma nova conversa será iniciada com {contactPhone} no primeiro envio.
              </p>
            )}

            {preview.data && (
              <div className="bg-muted/50 space-y-1 rounded-md border p-3 text-sm">
                <p className="font-medium">{preview.data.flow_name}</p>
                <p className="text-muted-foreground">
                  {preview.data.step_count} etapa(s). Primeira ação:{" "}
                  {ACTION_TYPE_LABELS[preview.data.first_action_type]} em{" "}
                  {formatDateTime(preview.data.first_action_at)}.
                </p>
                {preview.data.first_action_content && (
                  <p className="text-muted-foreground italic">
                    “{preview.data.first_action_content}”
                  </p>
                )}
              </div>
            )}

            {repliedRecently && lastInboundAt && (
              <p className="text-xs text-muted-foreground">
                Última resposta {formatRelative(lastInboundAt)} · {formatDateTime(lastInboundAt)}.
              </p>
            )}

            {hasProtectedRun ? (
              <p role="status" className="text-xs text-muted-foreground">
                Já existe acompanhamento inteligente. Consulte a agenda no pós-cotação; este fluxo
                não pode substituí-lo.
              </p>
            ) : (
              hasActiveRun && (
                <p className="text-muted-foreground text-xs">
                  Já existe um follow-up em andamento nesta conversa. Ele será encerrado e
                  substituído.
                </p>
              )
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={() => startMutation.mutate()}
            disabled={
              !canStartClassicFlow({
                selected: Boolean(selectedFlow),
                canContact: canStart,
                pending: startMutation.isPending,
                protectedRun: hasProtectedRun,
              })
            }
          >
            {startMutation.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
            Iniciar fluxo clássico
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

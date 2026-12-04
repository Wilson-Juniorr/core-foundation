export type PostQuoteRunView = {
  status: string;
  next_contact_at: string | null;
  next_contact_reason: string | null;
  next_contact_responsible: string | null;
  last_contact_accepted_at: string | null;
  stop_reason?: string | null;
  smart_state?: string | null;
};

export type PostQuoteActionView = {
  status: string;
  scheduled_for: string;
  decision_reason: string | null;
  send_state: string | null;
  last_error: string | null;
};

export type PostQuoteSignal = {
  run: PostQuoteRunView;
  action: PostQuoteActionView | null;
  reviews: number;
};

export function postQuoteOperationalView(signal: PostQuoteSignal | null | undefined) {
  if (!signal) return null;
  const { run, action, reviews } = signal;
  const uncertain = action?.send_state === "uncertain";
  const needsYou =
    run.status === "paused" ||
    run.next_contact_responsible === "human" ||
    uncertain ||
    reviews > 0 ||
    action?.status === "needs_approval" ||
    (action?.status === "blocked" && !uncertain);
  const closed = ["completed", "cancelled", "stopped", "failed"].includes(run.status);
  const pausedForHuman =
    run.status === "paused" &&
    run.next_contact_responsible === "human" &&
    run.stop_reason !== "post_quote_manual_pause";

  const nextAction = uncertain
    ? "Confirmar tentativa de envio"
    : reviews > 0
      ? "Revisar data mencionada"
      : pausedForHuman
        ? "Resolver pendência com você"
        : run.status === "paused"
          ? "Retomar ou reagendar"
          : action?.status === "needs_approval"
            ? "Revisar e aprovar mensagem"
            : action?.status === "processing"
              ? "Confirmar execução"
              : action?.status === "blocked"
                ? "Revisar bloqueio"
                : closed
                  ? "Nenhuma ação pendente"
                  : run.next_contact_responsible === "human"
                    ? "Responder cliente"
                    : action?.status === "scheduled"
                      ? "Follow-up automático"
                      : "Avaliar próximo follow-up";

  const responsible = closed
    ? "Ninguém"
    : uncertain || reviews > 0 || needsYou
      ? "Você"
      : run.next_contact_responsible === "none"
        ? "Ninguém"
        : "Agente";

  const mediaError =
    action?.last_error && /media|audio|image|document|pdf/i.test(action.last_error);
  const reason = uncertain
    ? "Sem confirmação suficiente; verifique o WhatsApp antes de qualquer nova tentativa."
    : reviews > 0
      ? "Data inválida ou ambígua aguardando sua revisão."
      : mediaError
        ? "Há uma falha de mídia; o anexo não foi considerado como lido."
        : (action?.decision_reason ??
          run.next_contact_reason ??
          "Sem motivo de espera registrado.");

  return {
    mode: closed ? ("closed" as const) : needsYou ? ("needs_you" as const) : ("automatic" as const),
    nextAction,
    nextAt: action?.scheduled_for ?? run.next_contact_at,
    reason,
    responsible,
    lastAcceptedAt: run.last_contact_accepted_at,
  };
}

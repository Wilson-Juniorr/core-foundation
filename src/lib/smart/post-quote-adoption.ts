/**
 * Troca de um ciclo inteligente antigo para o ritmo do pós-cotação. Funções puras,
 * espelhadas pela função transacional `adopt_legacy_post_quote_run`.
 */
import type { SendWindow } from "@/lib/followup/time";
import { DEFAULT_TIMEZONE } from "@/lib/followup/time";
import type { PostQuoteActivationPlan } from "./post-quote-activation";
import {
  POST_QUOTE_MAX_CONTACTS,
  firstContactNotBefore,
  nextSilenceContact,
} from "./post-quote-cadence";

/** Ciclos anteriores a esta data ficam como estão (decisão do consultor). */
export const LEGACY_ADOPTION_MIN_STARTED = new Date("2026-12-01T03:00:00.000Z");
const TOUCH_GAP_MS = 10 * 60_000;

export type AdoptionAction = {
  status: string;
  send_state: string | null;
  send_started_at: string | null;
  executed_at: string | null;
};

/** Envio em curso ou sem confirmação: a troca não pode decidir se chegou. */
export function adoptionTransportBlocked(actions: AdoptionAction[]): boolean {
  return actions.some(
    (action) =>
      action.status === "processing" ||
      action.send_state === "started" ||
      action.send_state === "uncertain" ||
      (action.status !== "sent" && (action.send_state ?? "rejected") !== "rejected") ||
      (action.status !== "sent" && action.send_state === null && action.send_started_at !== null),
  );
}

/** Contatos reais já entregues; mensagem e continuação em até 10 min contam uma vez. */
export function countDeliveredContacts(actions: AdoptionAction[]): {
  done: number;
  lastAt: Date | null;
} {
  const times = actions
    .filter((action) => action.status === "sent" && action.executed_at)
    .map((action) => new Date(action.executed_at as string).getTime())
    .filter((time) => Number.isFinite(time))
    .sort((a, b) => a - b);
  let done = 0;
  let previous: number | null = null;
  for (const time of times) {
    if (previous === null || time - previous > TOUCH_GAP_MS) done += 1;
    previous = time;
  }
  const last = times[times.length - 1];
  return { done, lastAt: last === undefined ? null : new Date(last) };
}

export type AdoptionSchedule = {
  at: Date;
  reason: string;
  responsible: "human" | "system";
  status: "active" | "paused";
  smartState: string;
};

/**
 * Próximo contato depois da troca: nunca imediato, nunca antes do que o cliente
 * combinou e sempre no ritmo desenhado a partir do último contato real.
 */
export function planAdoptionSchedule(input: {
  now: Date;
  startedAt: Date;
  done: number;
  lastContactAt: Date | null;
  /** Plano de ativação calculado com `activatedAt = startedAt`. */
  activation: PostQuoteActivationPlan;
  window?: SendWindow | null;
  timezone?: string;
}): AdoptionSchedule | null {
  const timezone = input.timezone ?? DEFAULT_TIMEZONE;
  const window = input.window ?? null;
  if (input.done >= POST_QUOTE_MAX_CONTACTS) return null;
  if (input.activation.responsible === "human") {
    return {
      at: input.activation.at,
      reason: input.activation.reason,
      responsible: "human",
      status: "paused",
      smartState: "needs_human",
    };
  }
  let at = input.activation.at;
  let reason = input.activation.reason;
  if (input.done > 0) {
    const silence = nextSilenceContact({
      doneContacts: input.done,
      activatedAt: input.startedAt,
      lastContactAt: input.lastContactAt,
      timezone,
    });
    if (!silence) return null;
    const floors = [
      silence.at.getTime(),
      input.activation.customerCommitmentAt?.getTime() ?? 0,
      input.activation.humanCooldownAt?.getTime() ?? 0,
    ];
    const floor = new Date(Math.max(...floors));
    const commitmentGoverns =
      input.activation.customerCommitmentAt !== null &&
      input.activation.customerCommitmentAt.getTime() === floor.getTime();
    at = commitmentGoverns
      ? input.activation.at
      : floor.getTime() === silence.at.getTime()
        ? silence.at
        : firstContactNotBefore(floor, timezone, window);
    reason = commitmentGoverns ? input.activation.reason : silence.goal;
  }
  // Data já vencida não vira envio imediato: próximo dia útil no horário padrão.
  if (at.getTime() <= input.now.getTime()) at = firstContactNotBefore(input.now, timezone, window);
  return {
    at,
    reason,
    responsible: "system",
    status: "active",
    smartState: input.activation.smartState === "human_active" ? "human_active" : "evaluating",
  };
}

const MESSAGES: Record<string, string> = {
  not_found: "Acompanhamento não encontrado. Atualize a lista.",
  already_adopted: "Este cliente já está no ritmo do pós-cotação.",
  too_old: "Acompanhamentos anteriores a dezembro ficam como estão.",
  not_eligible: "Este acompanhamento está pausado por você ou não é do tipo inteligente.",
  changed: "O acompanhamento mudou enquanto você conferia. Atualize a lista e confirme de novo.",
  opt_out: "O cliente pediu para não receber mensagens ou está com a automação desligada.",
  archived: "O cliente está arquivado.",
  uncertain_send:
    "Há um envio em andamento ou sem confirmação. Resolva na ficha do cliente antes de trocar.",
  cycle_full: "Este cliente já recebeu os oito contatos do ciclo.",
  opportunity: "Escolha a cotação aberta deste cliente ou a etapa onde ela será criada.",
};

/** Traduz o código devolvido pela função transacional; nada foi alterado em nenhum caso. */
export function adoptionErrorMessage(raw: string): string {
  const code = /adoption:(\w+)/.exec(raw)?.[1];
  const known = code ? MESSAGES[code] : undefined;
  return `${known ?? "Não foi possível trocar este acompanhamento."} Nada foi alterado.`;
}

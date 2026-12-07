import type { SendWindow } from "@/lib/followup/time";
import { decideReturn, type ReturnMode } from "./handoff";
import { firstContactNotBefore, nextAllowedDayAt } from "./post-quote-cadence";
import { humanCooldownUntil } from "./rules";
import { DEFAULT_TIMEZONE, nextAllowedInstant, zonedParts } from "@/lib/followup/time";
import { isBusinessDay } from "./business-calendar";

const DAY_MS = 86_400_000;

export const POST_QUOTE_RECENT_CONVERSATION_WAIT =
  "Ativo · aguardando intervalo da conversa recente";
export const POST_QUOTE_CUSTOMER_COMMITMENT_WAIT =
  "Ativo · aguardando o prazo combinado com o cliente";

export type PostQuoteActivationCommitment = {
  responsible: string;
  commitment_type: string;
  description: string;
  due_at: string | null;
  due_window_end: string | null;
};

export type PostQuoteActivationControl = {
  owner: string;
  handoff_kind: string | null;
  sensitive_since_handoff: boolean;
  last_human_message_at: string | null;
  last_inbound_at: string | null;
};

export type PostQuoteActivationPlan = {
  at: Date;
  reason: string;
  responsible: "human" | "system";
  status: "active" | "paused";
  smartState: "evaluating" | "human_active" | "needs_human";
  returnMode: ReturnMode;
  returnReason: string;
  activationFloorAt: Date;
  humanCooldownAt: Date | null;
  customerCommitmentAt: Date | null;
};

function commitmentDate(commitment: PostQuoteActivationCommitment): Date | null {
  const raw = commitment.due_at ?? commitment.due_window_end;
  if (!raw) return null;
  const at = new Date(raw);
  return Number.isFinite(at.getTime()) ? at : null;
}

function alignExplicitCommitment(at: Date, window: SendWindow | null, timezone: string): Date {
  const parts = zonedParts(at, timezone);
  let candidate = nextAllowedDayAt(at, parts.hour, timezone, parts.minute);
  for (let index = 0; index < 20; index += 1) {
    candidate = nextAllowedInstant(candidate, window, timezone);
    if (candidate.getTime() >= at.getTime() && isBusinessDay(candidate, timezone)) {
      return candidate;
    }
    const allowedParts = zonedParts(candidate, timezone);
    candidate = nextAllowedDayAt(
      new Date(candidate.getTime() + DAY_MS),
      allowedParts.hour,
      timezone,
      allowedParts.minute,
    );
  }
  throw new Error("Não foi possível encontrar um dia útil para o compromisso.");
}

/**
 * Planeja a inscrição, não a autorização de envio. Todos os pisos derivam de
 * evidências persistidas; o resultado pode ser gravado e reutilizado sem
 * recalcular "agora + intervalo" a cada execução do agendador.
 */
export function planPostQuoteActivation(input: {
  activatedAt: Date;
  control: PostQuoteActivationControl | null;
  commitments: PostQuoteActivationCommitment[];
  lastInboundText?: string | null;
  window?: SendWindow | null;
  timezone?: string;
}): PostQuoteActivationPlan {
  const timezone = input.timezone ?? DEFAULT_TIMEZONE;
  const window = input.window ?? null;
  const control = input.control;
  const humanPromise = input.commitments.find(
    (item) => item.responsible === "human" && item.commitment_type !== "requested_callback",
  );
  const returnDecision = decideReturn({
    now: input.activatedAt,
    timezone,
    handoffKind: control?.handoff_kind ?? null,
    sensitiveSinceHandoff: Boolean(control?.sensitive_since_handoff),
    lastInboundAt: control?.last_inbound_at ? new Date(control.last_inbound_at) : null,
    lastHumanAt: control?.last_human_message_at ? new Date(control.last_human_message_at) : null,
    lastInboundText: input.lastInboundText ?? null,
    pendingHumanPromise: humanPromise
      ? {
          description: humanPromise.description,
          dueAt: commitmentDate(humanPromise),
        }
      : null,
    instruction: null,
    aiProposal: null,
  });

  const activationFloorAt = new Date(input.activatedAt.getTime() + 24 * 3_600_000);
  const humanCooldownAt = control?.last_human_message_at
    ? humanCooldownUntil(new Date(control.last_human_message_at))
    : null;
  const customerCommitmentAt =
    input.commitments
      .filter((item) => item.responsible !== "human" && item.commitment_type !== "date_review")
      .map(commitmentDate)
      .filter((at): at is Date => at !== null)
      .sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
  const floorAt = new Date(
    Math.max(
      activationFloorAt.getTime(),
      humanCooldownAt?.getTime() ?? 0,
      customerCommitmentAt?.getTime() ?? 0,
    ),
  );
  const explicitCommitmentGoverns =
    customerCommitmentAt !== null && customerCommitmentAt.getTime() === floorAt.getTime();
  const at =
    explicitCommitmentGoverns && customerCommitmentAt
      ? alignExplicitCommitment(customerCommitmentAt, window, timezone)
      : firstContactNotBefore(floorAt, timezone, window);

  const humanHold = returnDecision.mode === "hold";
  const recentConversationGoverns =
    humanCooldownAt !== null && humanCooldownAt.getTime() > input.activatedAt.getTime();
  const reason = humanHold
    ? `Aguardando você · ${returnDecision.reason}`
    : explicitCommitmentGoverns
      ? POST_QUOTE_CUSTOMER_COMMITMENT_WAIT
      : recentConversationGoverns
        ? POST_QUOTE_RECENT_CONVERSATION_WAIT
        : "Entender em que ponto ficou a análise";

  return {
    at,
    reason,
    responsible: humanHold ? "human" : "system",
    status: humanHold ? "paused" : "active",
    smartState: humanHold
      ? "needs_human"
      : control?.owner === "human"
        ? "human_active"
        : "evaluating",
    returnMode: returnDecision.mode,
    returnReason: returnDecision.reason,
    activationFloorAt,
    humanCooldownAt,
    customerCommitmentAt,
  };
}

/**
 * Quando o agente volta num ciclo de pós-cotação, a data é a da agenda desenhada:
 * nunca antes de 24h da última mensagem do consultor e, se a data prevista já
 * passou, 10h do primeiro dia útil. A análise da conversa decide SE volta, não QUANDO.
 */
export function postQuoteReturnAt(input: {
  now: Date;
  lastHumanAt: Date | null;
  plannedAt: Date | null;
  timezone?: string;
  window?: SendWindow | null;
}): Date {
  const earliest = new Date(
    Math.max(
      input.now.getTime(),
      input.lastHumanAt ? humanCooldownUntil(input.lastHumanAt).getTime() : 0,
    ),
  );
  if (input.plannedAt && input.plannedAt.getTime() >= earliest.getTime())
    return alignExplicitCommitment(
      input.plannedAt,
      input.window ?? null,
      input.timezone ?? DEFAULT_TIMEZONE,
    );
  return firstContactNotBefore(earliest, input.timezone ?? DEFAULT_TIMEZONE, input.window ?? null);
}

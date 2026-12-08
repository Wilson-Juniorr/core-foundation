/**
 * Quando uma leitura da memória (objeção, "quer fechar") ainda segura a automação.
 * Regra do dono: preço e objeção são do consultor — mas só enquanto ele não tratou.
 * Uma objeção já respondida, ou esquecida há mais de uma semana, não pode
 * congelar o acompanhamento para sempre.
 */
export const OBJECTION_BLOCK_DAYS = 7;

export type HandoffHold = "blocking" | "informative" | "none";

function time(value: string | Date | null | undefined): number | null {
  if (!value) return null;
  const ms = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Objeção registrada pela leitura da conversa.
 * - respondida (você falou depois dela) → some;
 * - sem resposta e recente → trava a automação e pede você;
 * - sem resposta e antiga → continua visível, sem travar.
 * Sem data confiável, trata como recente a partir da última leitura conhecida.
 */
export function objectionHold(input: {
  objectionAt: string | Date | null | undefined;
  lastOutboundAt: string | Date | null | undefined;
  now: Date;
}): HandoffHold {
  const raised = time(input.objectionAt);
  const replied = time(input.lastOutboundAt);
  if (raised === null) return "informative";
  if (replied !== null && replied > raised) return "none";
  const ageDays = (input.now.getTime() - raised) / 86_400_000;
  return ageDays <= OBJECTION_BLOCK_DAYS ? "blocking" : "informative";
}

/**
 * "Quer fechar": trava enquanto o cliente espera você. Se a última palavra da
 * conversa foi sua, o item continua visível mas não trava o acompanhamento.
 */
export function readyToCloseBlocks(input: {
  lastInboundAt: string | Date | null | undefined;
  lastOutboundAt: string | Date | null | undefined;
}): boolean {
  const inbound = time(input.lastInboundAt);
  const outbound = time(input.lastOutboundAt);
  if (outbound === null) return true;
  if (inbound === null) return false;
  return inbound >= outbound;
}

/** Só retoma o que a própria pendência pausou e ninguém mexeu depois. */
export function shouldResumeAfterHandoff(input: {
  runStatus: string;
  runPausedAt: string | null;
  stopReason: string | null;
  recordedPausedAt: string | null | undefined;
}): boolean {
  if (input.runStatus !== "paused") return false;
  if (input.stopReason === "post_quote_manual_pause") return false;
  if (!input.recordedPausedAt) return true;
  return time(input.runPausedAt) === time(input.recordedPausedAt);
}

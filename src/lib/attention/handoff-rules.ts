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
 * A data gravada é a da leitura, não a da mensagem: uma releitura do histórico
 * carimba "agora" numa objeção de dias atrás. Como objeção só nasce de mensagem
 * do cliente, ela nunca é mais nova que a última mensagem dele.
 */
export function objectionHold(input: {
  objectionAt: string | Date | null | undefined;
  lastInboundAt?: string | Date | null | undefined;
  lastOutboundAt: string | Date | null | undefined;
  now: Date;
}): HandoffHold {
  const stamped = time(input.objectionAt);
  const inbound = time(input.lastInboundAt);
  const replied = time(input.lastOutboundAt);
  if (stamped === null) return "informative";
  const raised = inbound === null ? stamped : Math.min(stamped, inbound);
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

/**
 * Só retoma o que a própria pendência pausou e ninguém mexeu depois. Uma pausa
 * "feita por você" no pós-cotação só é desfeita com prova de que foi a pendência
 * (instante gravado, ou pausa nos dois minutos seguintes à criação dela — como
 * a versão anterior pausava).
 */
export function shouldResumeAfterHandoff(input: {
  runStatus: string;
  runPausedAt: string | null;
  stopReason: string | null;
  recordedPausedAt: string | null | undefined;
  itemFirstDetectedAt?: string | null;
}): boolean {
  if (input.runStatus !== "paused") return false;
  const pausedAt = time(input.runPausedAt);
  const recorded = time(input.recordedPausedAt);
  if (recorded !== null) return pausedAt === recorded;
  if (input.stopReason !== "post_quote_manual_pause") return true;
  const created = time(input.itemFirstDetectedAt);
  if (pausedAt === null || created === null) return false;
  return pausedAt >= created - 5_000 && pausedAt <= created + 120_000;
}

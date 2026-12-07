import { detectPriceTalk, detectTechnicalQuestion, isPassiveCustomerMessage } from "./handoff";
import { reviewMessage, similarity } from "./quality.server";
import type { SmartDecision, SmartStrategy } from "./types";

export type CommercialSituation =
  | "unknown"
  | "no_reply"
  | "analyzing"
  | "comparison"
  | "price"
  | "joint_decision"
  | "technical"
  | "callback"
  | "closing"
  | "conflicting"
  | "optout";
export const SITUATION_LABELS: Record<CommercialSituation, string> = {
  unknown: "Situação ainda não confirmada",
  no_reply: "Sem resposta registrada",
  analyzing: "Analisando as opções",
  comparison: "Comparando opções",
  price: "Objeção de preço confirmada",
  joint_decision: "Decisão conjunta mencionada",
  technical: "Dúvida técnica",
  callback: "Retorno combinado",
  closing: "Intenção de contratar",
  conflicting: "Contexto contraditório",
  optout: "Não quer acompanhamento",
};
type Message = { direction: string; text: string | null; at: string; type?: string };
export interface CommercialContext {
  recentMessages: Message[];
  memorySummary?: string | null;
  postQuoteContextNote?: string | null;
  consultantNotes?: string[];
  pendingCommitments: { responsible: string; description: string; due_at: string | null }[];
  postQuoteContact?: number | undefined;
  contactName?: string | null;
  now?: Date;
}
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
function evidenceSituation(text: string): CommercialSituation {
  const t = norm(text);
  if (
    /\b(nao me (chame|chama|mande)|pare de|nao (quero|tenho) mais interesse|nao quero mais|remova meu|pode parar)\b/.test(
      t,
    )
  )
    return "optout";
  if (
    !/\bnao (quero|vamos|pode) (contratar|fechar)\b/.test(t) &&
    /\b(quero (contratar|fechar)|vamos (contratar|fechar)|como (contrato|contratar)|pode (contratar|fechar))\b/.test(
      t,
    )
  )
    return "closing";
  if (
    detectTechnicalQuestion(text) &&
    (/\?/.test(t) || /\b(duvida|pergunta|qual|quais|como|preciso saber|quer saber)\b/.test(t))
  )
    return "technical";
  if (
    detectPriceTalk(text) &&
    !/\bnao (esta|ta|e|achei|achou) (caro|cara|puxado)\b/.test(t) &&
    /\b(caro|cara|puxado|fora|barato|barata|nao cabe|nao consigo pagar)\b/.test(t)
  )
    return "price";
  if (
    /\b(esposa|esposo|marido|socia|socio)\b/.test(t) &&
    /\b(convers|decid|ver|consult|analis)/.test(t)
  )
    return "joint_decision";
  if (/\b(compar|outra proposta|outro corretor|outras opcoes)/.test(t)) return "comparison";
  if (/\b(analis|avali|pensando|vou (olhar|ver))/.test(t)) return "analyzing";
  if (/\b(nao respondeu|sem resposta)\b/.test(t)) return "no_reply";
  return "unknown";
}

/** Only customer statements or the consultant's confirmed quote note establish a situation.
 * Unconfirmed AI memory is displayed, never promoted to evidence by this selector. */
export function commercialSituation(input: CommercialContext): {
  situation: CommercialSituation;
  summary: string;
  objective: string;
  hold: boolean;
} {
  const human = input.pendingCommitments.find((c) => c.responsible === "human");
  if (human)
    return {
      situation: "unknown" as const,
      summary: human.description,
      objective: `Cumprir ou revisar: ${human.description}`,
      hold: true,
    };
  const future = input.pendingCommitments.find(
    (c) => c.due_at && Date.parse(c.due_at) > (input.now ?? new Date()).getTime(),
  );
  if (future)
    return {
      situation: "callback" as const,
      summary: future.description,
      objective: "Aguardar o prazo combinado",
      hold: true,
    };
  const inbound = input.recentMessages
    .filter((m) => m.direction === "inbound" && m.text?.trim())
    .sort((a, b) => a.at.localeCompare(b.at));
  const last = inbound.at(-1);
  const direct =
    last?.text && !isPassiveCustomerMessage(last.text) ? evidenceSituation(last.text) : "unknown";
  const confirmedNote = input.consultantNotes?.[0] ?? input.postQuoteContextNote;
  const confirmed = confirmedNote ? evidenceSituation(confirmedNote) : "unknown";
  const conflicting =
    direct !== "unknown" &&
    confirmed !== "unknown" &&
    direct !== confirmed &&
    !["closing", "optout", "technical"].includes(direct);
  const situation = conflicting
    ? "conflicting"
    : direct !== "unknown"
      ? direct
      : last
        ? "unknown"
        : confirmed !== "unknown"
          ? confirmed
          : input.recentMessages.length > 0
            ? "no_reply"
            : "unknown";
  const objectives: Record<CommercialSituation, string> = {
    unknown: "Oferecer ajuda sem presumir objeções",
    no_reply: "Ajudar a comparar os principais pontos",
    analyzing: "Identificar uma dúvida na análise",
    comparison: "Identificar o critério mais importante na comparação",
    price:
      "Perguntar a faixa confortável e encaminhar a revisão de valor ao corretor, sem prometer redução",
    joint_decision: "Após o prazo, perguntar qual ponto ficou pendente na decisão conjunta",
    technical: "Corretor deve esclarecer a dúvida técnica",
    callback: "Retomar após o prazo combinado",
    closing: "Corretor deve conduzir a contratação; suspender cobrança genérica",
    conflicting: "Revisar a divergência entre a resposta e o resumo confirmado",
    optout: "Encerrar o acompanhamento sem marcar silêncio como perda",
  };
  return {
    situation,
    summary:
      last?.text?.slice(0, 240) ??
      confirmedNote?.slice(0, 240) ??
      "Sem evidência suficiente; acompanhamento neutro.",
    objective: objectives[situation],
    hold: ["price", "technical", "closing", "conflicting", "optout"].includes(situation),
  };
}

// Each entry has a distinct objective, not merely a paraphrase of the previous pitch.
export const COMMERCIAL_PITCHES = [
  {
    intent: "compare_help",
    situation: "unknown",
    text: "Conseguiu olhar as opções ou prefere que eu te ajude a comparar os principais pontos?",
  },
  {
    intent: "analysis_question",
    situation: "analyzing",
    text: "Ficou alguma dúvida nas opções ou você ainda está avaliando com calma?",
  },
  {
    intent: "comparison_criterion",
    situation: "comparison",
    text: "Qual ponto está pesando mais na sua comparação entre as opções?",
  },
  {
    intent: "joint_pending",
    situation: "joint_decision",
    text: "Depois da conversa de vocês, qual ponto ficou pendente para decidir?",
  },
  {
    intent: "priority",
    situation: "unknown",
    text: "O que é mais importante para você na escolha do plano neste momento?",
  },
  {
    intent: "obstacle",
    situation: "unknown",
    text: "Tem algum ponto da escolha que você gostaria de esclarecer com o corretor?",
  },
  {
    intent: "timing",
    situation: "unknown",
    text: "Você prefere retomar essa escolha em outro momento?",
  },
  {
    intent: "permission",
    situation: "unknown",
    text: "Ainda faz sentido eu te acompanhar nessa escolha ou prefere deixar para outro momento?",
  },
] as const;

/** Only the responsible human uses these; no automatic price or closing send. */
export const HUMAN_COMMERCIAL_PITCHES = {
  price: "Qual faixa de mensalidade fica confortável para você?",
  closing: "Confirmar com o cliente as opções e conduzir a contratação pessoalmente.",
  technical: "Esclarecer a dúvida sobre as opções antes de devolver o acompanhamento.",
} as const;
function intentOf(text: string): string | null {
  const t = norm(text);
  if (/compar/.test(t) && /criterio|pesando|importante/.test(t)) return "comparison_criterion";
  if (/compar/.test(t)) return "compare_help";
  if (/esposa|marido|conversa de voces|decisao conjunta|ponto.*pendente/.test(t))
    return "joint_pending";
  if (/avaliando|analis|duvida nas opcoes/.test(t)) return "analysis_question";
  if (/prioridade|mais importante/.test(t)) return "priority";
  if (/esclarecer|dificultando|ponto.*decisao/.test(t)) return "obstacle";
  if (/outro momento|mais adiante/.test(t))
    return /faz sentido|acompanhar/.test(t) ? "permission" : "timing";
  if (/faz sentido|continuar.*acompanh/.test(t)) return "permission";
  return null;
}
export function commercialPostQuoteDecision(
  input: CommercialContext,
  allowed: SmartStrategy[],
): SmartDecision {
  const fact = commercialSituation(input);
  const base = {
    strategy: null,
    message: null,
    reason: `${SITUATION_LABELS[fact.situation]}: ${fact.objective}`,
    confidence: 1,
    waitHours: 0,
    nextResponsible: "human" as const,
    model: "post-quote-commercial",
    promptVersion: "post-quote-commercial@1",
  };
  if ((input.postQuoteContact ?? 1) > 8)
    return {
      ...base,
      action: "complete",
      nextResponsible: "none",
      reason: "Teto de oito contatos atingido; preservar oportunidade.",
    };
  if (fact.situation === "optout") return { ...base, action: "complete", nextResponsible: "none" };
  if (fact.hold)
    return {
      ...base,
      reason: `${base.reason}${fact.situation === "price" ? ` · Pergunta para o corretor: ${HUMAN_COMMERCIAL_PITCHES.price}` : ""}`,
      action: fact.situation === "callback" ? "wait" : "handoff",
      waitHours: fact.situation === "callback" ? 1 : 0,
      handoffKind:
        fact.situation === "price" || fact.situation === "technical" || fact.situation === "closing"
          ? fact.situation
          : "low_confidence",
    };
  const previous = input.recentMessages
    .filter((m) => m.direction === "outbound" && m.text)
    .map((m) => m.text ?? "")
    .slice(-8);
  const used = new Set(previous.map(intentOf));
  const preferred =
    input.postQuoteContact === 1 && ["unknown", "no_reply"].includes(fact.situation)
      ? "compare_help"
      : null;
  const candidates = [...COMMERCIAL_PITCHES].sort(
    (a, b) =>
      Number(b.intent === preferred || b.situation === fact.situation) -
      Number(a.intent === preferred || a.situation === fact.situation),
  );
  const pitch = candidates.find(
    (p) =>
      (p.situation === "unknown" ||
        p.situation === fact.situation ||
        (p.situation === "analyzing" && fact.situation === "unknown")) &&
      !used.has(p.intent) &&
      previous.every((t) => similarity(p.text, t) < 0.42),
  );
  const strategy =
    allowed.find((s) => s === "LIGHT_FOLLOWUP") ??
    allowed.find((s) =>
      ["CHECK_IN", "QUESTION_DISCOVERY", "DECISION_SIMPLIFICATION", "SOFT_CLOSE"].includes(s),
    );
  if (!pitch || !strategy)
    return {
      ...base,
      action: "handoff",
      reason:
        "Revisar próximo objetivo: não há pitch distinto e seguro disponível; não insistir até completar oito contatos.",
    };
  const now = input.now ?? new Date();
  const hour = Number(
    new Intl.DateTimeFormat("en", {
      timeZone: "America/Sao_Paulo",
      hour: "numeric",
      hourCycle: "h23",
    }).format(now),
  );
  const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  const name = input.contactName?.trim().split(/\s+/)[0];
  // "Bom dia, Ana! Conseguiu olhar…" — saudação com o nome e a pergunta em frase própria.
  const message = `${greeting}${name && /^[\p{L}]{2,24}$/u.test(name) ? `, ${name}` : ""}! ${pitch.text}`;
  const quality = reviewMessage({
    message,
    contactName: input.contactName ?? null,
    previousOutbound: previous,
    inboundTexts: input.recentMessages
      .filter((m) => m.direction === "inbound")
      .map((m) => m.text ?? ""),
    memorySummary: input.memorySummary ?? null,
    contextNote: input.postQuoteContextNote ?? null,
    sensitivePhase: false,
    neutralFollowUp: true,
  });
  if (quality.verdict !== "ok")
    return { ...base, action: "handoff", reason: `Revisar mensagem: ${quality.reason}` };
  return {
    ...base,
    action: "send",
    strategy,
    message,
    nextResponsible: "customer",
    reason: `${SITUATION_LABELS[fact.situation]}: ${fact.objective}. Objetivo deste contato: ${pitch.intent}.`,
  };
}

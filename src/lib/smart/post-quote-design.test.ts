/**
 * Contrato do pós-cotação como foi desenhado com o consultor: ritmo, memória da
 * contagem, leitura de respostas e datas. Cada caso nasceu de uma regra combinada
 * ou de uma conversa real (textos anonimizados).
 */
import { describe, expect, it } from "vitest";
import {
  customerBurstText,
  customerOwedReply,
  decideReturn,
  isPassiveCustomerMessage,
  isSelfManagedCustomerReply,
} from "./handoff";
import { planPostQuoteActivation, postQuoteReturnAt } from "./post-quote-activation";
import { makeWindow } from "@/lib/followup/time";
import {
  adoptionTransportBlocked,
  countDeliveredContacts,
  planAdoptionSchedule,
} from "./post-quote-adoption";
import {
  POST_QUOTE_CADENCE,
  POST_QUOTE_MAX_CONTACTS,
  firstContactAt,
  nextSilenceContact,
} from "./post-quote-cadence";
import {
  COMMERCIAL_PITCHES,
  HUMAN_COMMERCIAL_PITCHES,
  commercialSituation,
} from "./post-quote-commercial";
import { detectPriceTalk, detectTechnicalQuestion } from "./handoff";
import { isBusinessDay } from "./business-calendar";
import { VAGUE_WINDOW_MAX_DAYS, extractCommitments } from "./rules";
import { zonedParts } from "@/lib/followup/time";

// Segunda-feira, 07/12/2026, 19h30 em São Paulo.
const now = new Date("2026-12-07T22:30:00.000Z");
const sp = (date: Date) => zonedParts(date, "America/Sao_Paulo");

describe("ritmo desenhado: primeiro contato", () => {
  it.each([
    ["sábado 23h28", "2026-12-06T02:28:00Z", "2026-12-07T13:00:00.000Z"],
    ["segunda 18h20", "2026-12-07T21:20:00Z", "2026-12-09T13:00:00.000Z"],
    ["quinta 9h", "2026-12-10T12:00:00Z", "2026-12-11T13:00:00.000Z"],
    ["sexta 15h (pula o fim de semana)", "2026-12-11T18:00:00Z", "2026-12-14T13:00:00.000Z"],
    ["véspera de Natal (pula o feriado)", "2026-12-23T15:00:00Z", "2026-12-28T13:00:00.000Z"],
    ["virada do ano", "2026-12-30T15:00:00Z", "2027-01-04T13:00:00.000Z"],
  ])("ativação %s → 10h do primeiro dia útil depois de 24h", (_label, activated, expected) => {
    const at = firstContactAt(new Date(activated));
    expect(at.toISOString()).toBe(expected);
    expect(at.getTime() - new Date(activated).getTime()).toBeGreaterThanOrEqual(24 * 3_600_000);
    expect(sp(at).hour).toBe(10);
    expect(isBusinessDay(at, "America/Sao_Paulo")).toBe(true);
  });
});

describe("ritmo desenhado: os oito contatos", () => {
  it("são oito, com intervalos 3-3-4-5-5-7-7 dias depois do primeiro", () => {
    expect(POST_QUOTE_MAX_CONTACTS).toBe(8);
    expect(POST_QUOTE_CADENCE.map((step) => step.days)).toEqual([0, 3, 3, 4, 5, 5, 7, 7]);
    expect(POST_QUOTE_CADENCE.map((step) => step.contact)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
  it("cada contato tem um objetivo diferente e o último encerra com respeito", () => {
    const goals = POST_QUOTE_CADENCE.map((step) => step.goal);
    expect(new Set(goals).size).toBe(8);
    expect(goals[7]).toMatch(/encerrar/i);
  });
  it.each([
    [1, "2026-12-03T12:01:00Z", "2026-12-07T18:00:00.000Z"],
    [2, "2026-12-07T18:00:00Z", "2026-12-10T13:00:00.000Z"],
    [3, "2026-12-10T13:00:00Z", "2026-12-14T18:00:00.000Z"],
    [4, "2026-12-14T18:00:00Z", "2026-12-21T13:00:00.000Z"],
    [7, "2027-01-04T18:00:00Z", "2027-01-11T18:00:00.000Z"],
  ])("depois de %i contato(s), o próximo sai no dia útil previsto", (done, last, expected) => {
    const next = nextSilenceContact({
      doneContacts: done,
      activatedAt: new Date("2026-12-01T20:00:00Z"),
      lastContactAt: new Date(last),
    });
    expect(next?.contact).toBe(done + 1);
    expect(next?.at.toISOString()).toBe(expected);
  });
  it("todos os contatos caem em dia útil, às 10h ou 15h", () => {
    let last = new Date("2026-12-08T13:00:00Z");
    for (let done = 1; done < 8; done += 1) {
      const next = nextSilenceContact({
        doneContacts: done,
        activatedAt: now,
        lastContactAt: last,
      });
      expect(next).not.toBeNull();
      const at = next?.at as Date;
      expect(isBusinessDay(at, "America/Sao_Paulo")).toBe(true);
      expect([10, 15]).toContain(sp(at).hour);
      expect(at.getTime()).toBeGreaterThan(last.getTime());
      last = at;
    }
  });
  it("oito é teto: depois do oitavo não existe nono contato", () => {
    expect(
      nextSilenceContact({ doneContacts: 8, activatedAt: now, lastContactAt: now }),
    ).toBeNull();
    expect(
      nextSilenceContact({ doneContacts: 12, activatedAt: now, lastContactAt: now }),
    ).toBeNull();
  });
  it("a mesma evidência dá sempre a mesma data (não deriva a cada passagem)", () => {
    const input = {
      doneContacts: 3,
      activatedAt: new Date("2026-12-01T20:00:00Z"),
      lastContactAt: new Date("2026-12-10T13:00:00Z"),
    };
    const first = nextSilenceContact(input)?.at.toISOString();
    for (let i = 0; i < 5; i += 1) expect(nextSilenceContact(input)?.at.toISOString()).toBe(first);
  });
});

describe("memória da contagem", () => {
  const sent = (at: string) => ({
    status: "sent",
    send_state: "accepted",
    send_started_at: at,
    executed_at: at,
  });
  it("mensagem e continuação em até 10 minutos são um contato só", () => {
    const { done } = countDeliveredContacts([
      sent("2026-12-03T12:00:00Z"),
      sent("2026-12-03T12:01:00Z"),
      sent("2026-12-03T12:09:00Z"),
    ]);
    expect(done).toBe(1);
  });
  it("envios em dias diferentes contam separados e guardam o último", () => {
    const result = countDeliveredContacts([
      sent("2026-12-07T13:00:00Z"),
      sent("2026-12-03T12:00:00Z"),
    ]);
    expect(result.done).toBe(2);
    expect(result.lastAt?.toISOString()).toBe("2026-12-07T13:00:00.000Z");
  });
  it.each(["scheduled", "needs_approval", "cancelled", "failed", "stale", "blocked"])(
    "rascunho ou tentativa '%s' não conta como contato",
    (status) => {
      const { done, lastAt } = countDeliveredContacts([
        { status, send_state: null, send_started_at: null, executed_at: "2026-12-03T12:00:00Z" },
      ]);
      expect(done).toBe(0);
      expect(lastAt).toBeNull();
    },
  );
  it.each([
    ["processing", null],
    ["scheduled", "started"],
    ["failed", "uncertain"],
    ["scheduled", "accepted"],
  ])("envio sem confirmação (%s/%s) impede a troca de ritmo", (status, send_state) => {
    expect(
      adoptionTransportBlocked([{ status, send_state, send_started_at: null, executed_at: null }]),
    ).toBe(true);
  });
  it("contato entregue e rascunho limpo não impedem a troca", () => {
    expect(
      adoptionTransportBlocked([
        sent("2026-12-03T12:00:00Z"),
        { status: "needs_approval", send_state: null, send_started_at: null, executed_at: null },
      ]),
    ).toBe(false);
  });
});

describe("resposta do cliente: quem deve falar agora", () => {
  it.each([
    "Oi! Eu abri o PDF! Vou dar uma olhada! Sou a Maria, a mãe da Joana. Se eu tiver alguma dúvida, eu te pergunto. Obrigada.",
    "Oi\nAmanha verifico com calma\nMuito obrigado",
    "Tudo bem, obrigada!  Vou analisar com calma certinho aí te retorno",
    "Vou ver com calma e te aviso",
    "Recebi o material, obrigada",
    "Ok, vou conversar com meu marido",
    "Vamos analisar aqui e qualquer coisa te chamo",
    "Perfeito, muito obrigada",
    "Vou dar uma lida hoje à noite",
    "Depois vejo com calma",
    "Qualquer dúvida te chamo",
    "Bom dia! Recebi a proposta. Vou avaliar.",
  ])("'%s' é aviso de análise: não deixa pergunta esperando o consultor", (text) => {
    expect(isSelfManagedCustomerReply(text)).toBe(true);
    expect(customerOwedReply(text)).toBe(false);
  });
  it.each([
    "Qual a carência?",
    "Vou analisar, mas achei caro",
    "Vou ver. Consegue um desconto",
    "Pode me ligar amanhã",
    "Quero fechar",
    "Vou analisar. Não gostei da rede",
    "Me manda a opção com quarto individual",
    "Vou olhar. Tem cobertura em Guarulhos",
    "Preciso de mais opções",
    "kkk sei lá",
    "Gostaria de incluir meu filho",
    "Vou falar a verdade, achei ruim",
    "Vou pensar em desistir",
    "Vou analisar e aguardo sua resposta",
    "Vou conversar, falta você enviar a proposta",
    "Vou analisar e espero que me envie a outra opção",
    "Vou conversar com você amanhã",
    "Vou analisar depois que enviar a proposta",
    "Qualquer dúvida é por sua conta responder",
  ])("'%s' pede resposta do consultor", (text) => {
    expect(isSelfManagedCustomerReply(text)).toBe(false);
    expect(customerOwedReply(text)).toBe(true);
  });
  it.each([null, undefined, "", "   "])("texto ausente (%s) mantém a trava", (text) => {
    expect(customerOwedReply(text)).toBe(true);
  });
  it("saudação simples continua não sendo dívida", () => {
    expect(isPassiveCustomerMessage("Bom dia")).toBe(true);
    expect(customerOwedReply("Bom dia")).toBe(false);
  });
  it("texto longo demais não é presumido como simples aviso", () => {
    expect(isSelfManagedCustomerReply(`Vou analisar. ${"Obrigada. ".repeat(60)}`)).toBe(false);
  });
});

describe("respostas seguidas lidas em conjunto", () => {
  const msg = (direction: string, text_content: string | null) => ({ direction, text_content });
  it("junta na ordem em que o cliente escreveu, até a última mensagem enviada", () => {
    expect(
      customerBurstText([
        msg("inbound", "Muito obrigado"),
        msg("inbound", "Amanha verifico com calma"),
        msg("inbound", "Oi"),
        msg("outbound", "Segue a proposta"),
        msg("inbound", "Qual a carência?"),
      ]),
    ).toBe("Oi\nAmanha verifico com calma\nMuito obrigado");
  });
  it("pergunta antes do agradecimento não se perde", () => {
    const text = customerBurstText([msg("inbound", "Obrigado"), msg("inbound", "Qual o valor?")]);
    expect(customerOwedReply(text)).toBe(true);
  });
  it("áudio ou arquivo sem texto deixa a leitura desconhecida", () => {
    expect(customerBurstText([msg("inbound", "Obrigado"), msg("inbound", null)])).toBeNull();
  });
  it("sem resposta depois da última mensagem enviada não há texto", () => {
    expect(customerBurstText([msg("outbound", "Oi"), msg("inbound", "Olá")])).toBeNull();
    expect(customerBurstText([])).toBeNull();
  });
  it("muitos agradecimentos não escondem uma pergunta fora do limite de leitura", () => {
    const burst = [
      ...Array.from({ length: 8 }, () => msg("inbound", "Obrigado")),
      msg("inbound", "Qual o valor?"),
    ];
    expect(customerBurstText(burst)).toBeNull();
    expect(customerOwedReply(customerBurstText(burst))).toBe(true);
  });
});

describe("retomada usa a agenda, não um novo intervalo sugerido pela IA", () => {
  it("preserva a data futura e seus minutos", () => {
    const at = postQuoteReturnAt({
      now,
      lastHumanAt: null,
      plannedAt: new Date("2026-12-11T17:35:00Z"),
    });
    expect(at.toISOString()).toBe("2026-12-11T17:35:00.000Z");
  });
  it("agenda vencida volta no próximo dia útil às 10h, sem envio na análise", () => {
    expect(
      postQuoteReturnAt({
        now,
        lastHumanAt: null,
        plannedAt: new Date("2026-12-07T13:00:00Z"),
      }).toISOString(),
    ).toBe("2026-12-08T13:00:00.000Z");
  });
  it("conversa recente mantém o piso de 24 horas", () => {
    expect(
      postQuoteReturnAt({
        now,
        lastHumanAt: new Date("2026-12-07T21:20:00Z"),
        plannedAt: null,
      }).toISOString(),
    ).toBe("2026-12-09T13:00:00.000Z");
  });
  it("a janela do consultor é respeitada até em data futura persistida", () => {
    expect(
      postQuoteReturnAt({
        now,
        lastHumanAt: null,
        plannedAt: new Date("2026-12-08T13:00:00Z"),
        window: makeWindow("14:00", "18:00"),
      }).toISOString(),
    ).toBe("2026-12-08T17:00:00.000Z");
  });
  it("Natal não recebe retomada", () => {
    expect(
      postQuoteReturnAt({
        now,
        lastHumanAt: null,
        plannedAt: new Date("2026-12-25T13:00:00Z"),
      }).toISOString(),
    ).toBe("2026-12-28T13:00:00.000Z");
  });
});

describe("árbitro de retomada com respostas reais", () => {
  const base = {
    now,
    handoffKind: null,
    sensitiveSinceHandoff: false,
    lastInboundAt: new Date("2026-12-05T10:31:00Z"),
    lastHumanAt: new Date("2026-12-04T23:04:00Z"),
    pendingHumanPromise: null,
    instruction: null,
    aiProposal: null,
  };
  it("cliente avisou que vai olhar: o acompanhamento segue, não fica preso com o consultor", () => {
    const decision = decideReturn({ ...base, lastInboundText: "Abri o PDF. Vou dar uma olhada." });
    expect(decision.mode).toBe("auto");
    expect(decision.at).not.toBeNull();
  });
  it("pergunta do cliente: fica com o consultor", () => {
    const decision = decideReturn({ ...base, lastInboundText: "Qual a carência?" });
    expect(decision).toMatchObject({ mode: "hold", at: null });
  });
  it("texto desconhecido: fica com o consultor", () => {
    expect(decideReturn({ ...base, lastInboundText: null }).mode).toBe("hold");
  });
  it("promessa do consultor continua valendo mesmo com aviso de análise", () => {
    const decision = decideReturn({
      ...base,
      lastInboundText: "Vou analisar",
      pendingHumanPromise: { dueAt: null, description: "enviar nova opção" },
    });
    expect(decision.mode).toBe("hold");
  });
  it("assunto sensível nunca volta sozinho, mesmo com aviso de análise", () => {
    const decision = decideReturn({
      ...base,
      handoffKind: "price",
      lastInboundText: "Vou analisar",
    });
    expect(decision.mode).toBe("confirm");
  });
  it("instrução de segurar do consultor vence tudo", () => {
    const decision = decideReturn({
      ...base,
      lastInboundText: "Vou analisar",
      instruction: { mode: "hold", at: null, reason: "eu cuido" },
    });
    expect(decision).toMatchObject({ mode: "hold", source: "instruction" });
  });
});

describe("ativação com conversa recente", () => {
  const control = {
    owner: "ai",
    handoff_kind: null,
    sensitive_since_handoff: false,
    last_human_message_at: "2026-12-04T23:04:00.000Z",
    last_inbound_at: "2026-12-05T10:31:00.000Z",
  };
  const activatedAt = new Date("2026-12-06T01:18:00Z");
  it("aviso de análise deixa o agente responsável e agenda 10h de dia útil", () => {
    const plan = planPostQuoteActivation({
      activatedAt,
      control,
      commitments: [],
      lastInboundText: "Abri o PDF! Vou dar uma olhada. Obrigada.",
    });
    expect(plan.responsible).toBe("system");
    expect(plan.status).toBe("active");
    expect(plan.at.toISOString()).toBe("2026-12-07T13:00:00.000Z");
  });
  it("pergunta sem resposta deixa o consultor responsável, sem envio", () => {
    const plan = planPostQuoteActivation({
      activatedAt,
      control,
      commitments: [],
      lastInboundText: "Tem carência?",
    });
    expect(plan.responsible).toBe("human");
    expect(plan.status).toBe("paused");
  });
  it("prazo pedido pelo cliente vence o ritmo padrão", () => {
    const plan = planPostQuoteActivation({
      activatedAt,
      control: { ...control, last_inbound_at: null },
      commitments: [
        {
          responsible: "customer",
          commitment_type: "callback_on_weekday",
          description: "Retomar na sexta",
          due_at: "2026-12-11T18:00:00.000Z",
          due_window_end: null,
        },
      ],
    });
    expect(plan.at.toISOString()).toBe("2026-12-11T18:00:00.000Z");
  });
  it("sem nenhum histórico ainda assim agenda o primeiro contato neutro", () => {
    const plan = planPostQuoteActivation({ activatedAt, control: null, commitments: [] });
    expect(plan.responsible).toBe("system");
    expect(plan.at.toISOString()).toBe("2026-12-07T13:00:00.000Z");
  });
});

describe("troca para o ritmo desenhado", () => {
  const startedAt = new Date("2026-12-06T02:28:00Z");
  const activation = planPostQuoteActivation({
    activatedAt: startedAt,
    control: null,
    commitments: [],
  });
  it("data já vencida nunca vira envio imediato: próximo dia útil às 10h", () => {
    const plan = planAdoptionSchedule({ now, startedAt, done: 0, lastContactAt: null, activation });
    expect(plan?.at.toISOString()).toBe("2026-12-08T13:00:00.000Z");
    expect(plan?.status).toBe("active");
  });
  it("mantém a contagem: com um contato feito, o próximo é o segundo", () => {
    const plan = planAdoptionSchedule({
      now: new Date("2026-12-04T15:00:00Z"),
      startedAt: new Date("2026-12-01T20:51:00Z"),
      done: 1,
      lastContactAt: new Date("2026-12-03T12:01:00Z"),
      activation: planPostQuoteActivation({
        activatedAt: new Date("2026-12-01T20:51:00Z"),
        control: null,
        commitments: [],
      }),
    });
    expect(plan?.at.toISOString()).toBe("2026-12-07T18:00:00.000Z");
    expect(plan?.reason).toBe(POST_QUOTE_CADENCE[1]?.goal);
  });
  it("ciclo com oito contatos não é reaberto", () => {
    expect(
      planAdoptionSchedule({ now, startedAt, done: 8, lastContactAt: now, activation }),
    ).toBeNull();
  });
  it("cliente esperando resposta: troca fica em espera com o consultor", () => {
    const held = planPostQuoteActivation({
      activatedAt: startedAt,
      control: {
        owner: "ai",
        handoff_kind: null,
        sensitive_since_handoff: false,
        last_human_message_at: "2026-12-04T00:00:00.000Z",
        last_inbound_at: "2026-12-05T00:00:00.000Z",
      },
      commitments: [],
      lastInboundText: "Qual a rede credenciada?",
    });
    const plan = planAdoptionSchedule({
      now,
      startedAt,
      done: 0,
      lastContactAt: null,
      activation: held,
    });
    expect(plan).toMatchObject({
      responsible: "human",
      status: "paused",
      smartState: "needs_human",
    });
  });
});

describe("datas ditas na conversa", () => {
  const read = (text: string, direction: "inbound" | "outbound" = "inbound") =>
    extractCommitments({ text, direction, now });
  it.each([
    "06/12/1977",
    "minha filha nasceu em 03/02/2015",
    "te mandei os documentos 03/12",
    "o plano antigo venceu em 30/11/2026",
    "o plano antigo venceu dia 30/11/2026",
  ])("data que já passou ('%s') não vira combinado de retorno", (text) => {
    expect(read(text)).toEqual([]);
  });
  it("data de nascimento enviada pelo consultor também não vira promessa", () => {
    expect(read("06/12/1977", "outbound")).toEqual([]);
  });
  it("'me chama 05/01' dito em dezembro é o próximo janeiro", () => {
    const dates = read("me chama 05/01").map((item) => item.due_at);
    expect(dates).toContain("2027-01-05T13:00:00.000Z");
  });
  it("data futura com ano continua valendo", () => {
    const dates = read("me chama dia 15/12/2026").map((item) => item.due_at);
    expect(dates).toContain("2026-12-15T13:00:00.000Z");
  });
  it("frase sobre outro assunto com 'mais pra frente' não adia nada", () => {
    expect(read("Não pode ser tão caro, pq mais pra frente quero colocar meus filhos")).toEqual([]);
  });
  it("pedido vago real espera no máximo 14 dias", () => {
    expect(VAGUE_WINDOW_MAX_DAYS).toBe(14);
    const [item] = read("me chama mês que vem");
    expect(["vague_window", "requested_callback"]).toContain(item?.commitment_type);
    expect(item?.due_window_end).toBe("2026-12-21T13:00:00.000Z");
    const days = (Date.parse(item?.due_window_end ?? "") - now.getTime()) / 86_400_000;
    expect(days).toBeLessThanOrEqual(14);
  });
});

describe("situação comercial só com evidência", () => {
  const ctx = (text: string | null) => ({
    recentMessages: text ? [{ direction: "inbound", text, at: "2026-12-05T10:00:00Z" }] : [],
    pendingCommitments: [],
    now,
  });
  it.each([
    ["Vou analisar com calma", "analyzing"],
    ["Estou comparando com outra proposta", "comparison"],
    ["Vou conversar com meu marido e decidir", "joint_decision"],
  ])("'%s' → %s, sem travar o acompanhamento", (text, situation) => {
    const fact = commercialSituation(ctx(text));
    expect(fact.situation).toBe(situation);
    expect(fact.hold).toBe(false);
  });
  it.each([
    ["Achei caro", "price"],
    ["Qual a carência?", "technical"],
    ["Quero contratar", "closing"],
  ])("'%s' → %s vai para o consultor", (text, situation) => {
    const fact = commercialSituation(ctx(text));
    expect(fact.situation).toBe(situation);
    expect(fact.hold).toBe(true);
  });
  it("sem nenhuma resposta não presume objeção nem decisão conjunta", () => {
    const fact = commercialSituation(ctx(null));
    expect(["unknown", "no_reply"]).toContain(fact.situation);
    expect(fact.hold).toBe(false);
  });
  it("agradecimento não vira objeção de preço nem decisão conjunta", () => {
    const fact = commercialSituation(ctx("Obrigada"));
    expect(["price", "joint_decision"]).not.toContain(fact.situation);
  });
});

describe("mensagens-base do agente", () => {
  it.each(COMMERCIAL_PITCHES.map((pitch) => [pitch.intent, pitch.text]))(
    "'%s' é curta, tem uma pergunta só e não fala de preço nem de detalhe técnico",
    (_intent, text) => {
      expect(text.length).toBeLessThanOrEqual(110);
      expect(text.split("?").length - 1).toBe(1);
      expect(detectPriceTalk(text)).toBe(false);
      expect(detectTechnicalQuestion(text)).toBe(false);
      expect(text).not.toMatch(/desconto|promo|última chance|urgente|só hoje/i);
    },
  );
  it("as oito têm intenções diferentes", () => {
    expect(new Set(COMMERCIAL_PITCHES.map((pitch) => pitch.intent)).size).toBe(8);
  });
  it("preço, fechamento e dúvida técnica só existem como orientação ao consultor", () => {
    expect(Object.keys(HUMAN_COMMERCIAL_PITCHES).sort()).toEqual(["closing", "price", "technical"]);
    expect(COMMERCIAL_PITCHES.some((pitch) => /mensalidade|valor/i.test(pitch.text))).toBe(false);
  });
});

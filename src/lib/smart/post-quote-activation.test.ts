import { describe, expect, it } from "vitest";
import { makeWindow } from "@/lib/followup/time";
import {
  planPostQuoteActivation,
  POST_QUOTE_CUSTOMER_COMMITMENT_WAIT,
  POST_QUOTE_RECENT_CONVERSATION_WAIT,
  type PostQuoteActivationCommitment,
  type PostQuoteActivationControl,
} from "./post-quote-activation";
import { localInstant } from "./post-quote-cadence";

const timezone = "America/Sao_Paulo";
const at = (day: number, hour: number, minute = 0) =>
  localInstant(2026, 3, day, hour, minute, timezone);
const control = (patch: Partial<PostQuoteActivationControl> = {}): PostQuoteActivationControl => ({
  owner: "ai",
  handoff_kind: null,
  sensitive_since_handoff: false,
  last_human_message_at: null,
  last_inbound_at: null,
  ...patch,
});
const commitment = (
  patch: Partial<PostQuoteActivationCommitment> = {},
): PostQuoteActivationCommitment => ({
  responsible: "customer",
  commitment_type: "requested_callback",
  description: "Cliente pediu retorno",
  due_at: null,
  due_window_end: null,
  ...patch,
});

describe("arma o pós-cotação sem autorizar envio", () => {
  it("cotação ontem e ativação dentro de 24h: agenda futura, contador inicial e motivo de conversa recente", () => {
    const activatedAt = at(9, 9);
    const plan = planPostQuoteActivation({
      activatedAt,
      control: control({
        owner: "human",
        last_human_message_at: at(8, 10).toISOString(),
        last_inbound_at: at(8, 9).toISOString(),
      }),
      commitments: [],
      lastInboundText: "obrigado",
      timezone,
    });
    expect(plan.at).toEqual(at(10, 10));
    expect(plan.at.getTime()).toBeGreaterThan(activatedAt.getTime() + 24 * 3_600_000 - 1);
    expect(plan.status).toBe("active");
    expect(plan.responsible).toBe("system");
    expect(plan.reason).toBe(POST_QUOTE_RECENT_CONVERSATION_WAIT);
  });

  it("depois de 47h não inventa uma trava de 48h", () => {
    const plan = planPostQuoteActivation({
      activatedAt: at(9, 9),
      control: control({ last_human_message_at: at(7, 10).toISOString() }),
      commitments: [],
      timezone,
    });
    expect(plan.at).toEqual(at(10, 10));
    expect(plan.status).toBe("active");
    expect(plan.reason).not.toContain("48");
  });

  it("sem histórico usa contexto neutro e mantém a regra de 24h", () => {
    const plan = planPostQuoteActivation({
      activatedAt: at(9, 9),
      control: null,
      commitments: [],
      timezone,
    });
    expect(plan.at).toEqual(at(10, 10));
    expect(plan.status).toBe("active");
    expect(plan.reason).toBe("Entender em que ponto ficou a análise");
  });

  it("preserva data, hora e minutos de um prazo posterior do cliente", () => {
    const due = at(12, 14, 25);
    const plan = planPostQuoteActivation({
      activatedAt: at(9, 9),
      control: null,
      commitments: [commitment({ due_at: due.toISOString() })],
      timezone,
    });
    expect(plan.at).toEqual(due);
    expect(plan.reason).toBe(POST_QUOTE_CUSTOMER_COMMITMENT_WAIT);
  });

  it("prazo do cliente em domingo vai ao próximo dia útil sem perder os minutos", () => {
    const due = at(15, 14, 25);
    const plan = planPostQuoteActivation({
      activatedAt: at(9, 9),
      control: null,
      commitments: [commitment({ due_at: due.toISOString() })],
      timezone,
    });
    expect(plan.at).toEqual(at(16, 14, 25));
  });

  it("respeita feriado nacional e janela útil", () => {
    const activatedAt = localInstant(2026, 11, 19, 9, 0, timezone);
    const plan = planPostQuoteActivation({
      activatedAt,
      control: null,
      commitments: [],
      timezone,
    });
    expect(plan.at).toEqual(localInstant(2026, 11, 23, 10, 0, timezone));
  });

  it("usa a interseção quando 10h está fora da janela", () => {
    const plan = planPostQuoteActivation({
      activatedAt: at(9, 9),
      control: null,
      commitments: [],
      window: makeWindow("11:00", "12:00"),
      timezone,
    });
    expect(plan.at).toEqual(at(10, 11));
  });

  it("não recalcula a agenda a partir de um novo tick com as mesmas evidências", () => {
    const input = {
      activatedAt: at(9, 9),
      control: control({ last_human_message_at: at(8, 10).toISOString() }),
      commitments: [],
      timezone,
    };
    const first = planPostQuoteActivation(input);
    const repeated = planPostQuoteActivation(input);
    expect(repeated.at).toEqual(first.at);
    expect(repeated.activationFloorAt).toEqual(first.activationFloorAt);
  });
});

describe("distingue conversa recente de dívida humana real", () => {
  it("owner humano e saudação não provam dívida", () => {
    const plan = planPostQuoteActivation({
      activatedAt: at(9, 9),
      control: control({
        owner: "human",
        last_human_message_at: at(8, 10).toISOString(),
        last_inbound_at: at(8, 11).toISOString(),
      }),
      commitments: [],
      lastInboundText: "bom dia",
      timezone,
    });
    expect(plan.status).toBe("active");
    expect(plan.smartState).toBe("human_active");
    expect(plan.responsible).toBe("system");
  });

  it("pergunta real pendente arma em espera identificada com revisão futura", () => {
    const plan = planPostQuoteActivation({
      activatedAt: at(9, 9),
      control: control({
        owner: "human",
        last_human_message_at: at(8, 10).toISOString(),
        last_inbound_at: at(9, 8).toISOString(),
      }),
      commitments: [],
      lastInboundText: "Qual é a carência para internação?",
      timezone,
    });
    expect(plan.status).toBe("paused");
    expect(plan.smartState).toBe("needs_human");
    expect(plan.responsible).toBe("human");
    expect(plan.at.getTime()).toBeGreaterThan(at(9, 9).getTime());
    expect(plan.reason).toContain("Aguardando você");
  });

  it("compromisso humano permanece com o corretor e não vira follow-up no fim do cooldown", () => {
    const plan = planPostQuoteActivation({
      activatedAt: at(9, 9),
      control: control({ owner: "human", last_human_message_at: at(8, 10).toISOString() }),
      commitments: [
        commitment({
          responsible: "human",
          commitment_type: "seller_response",
          description: "Enviar opção por valor",
        }),
      ],
      timezone,
    });
    expect(plan.status).toBe("paused");
    expect(plan.responsible).toBe("human");
    expect(plan.returnMode).toBe("hold");
    expect(plan.reason).toContain("Enviar opção por valor");
  });
});

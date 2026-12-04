import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decideNextStep, type SmartDecisionInput } from "./decision.server";
import { commercialSituation, commercialPostQuoteDecision } from "./post-quote-commercial";
import { reviewMessage } from "./quality.server";
import { serviceCompletionBlock } from "./handoff";
const gateway = vi.hoisted(() => vi.fn());
vi.mock("@/lib/ai/gateway.server", () => ({ completeStructured: gateway }));
const at = "2026-12-04T13:00:00Z";
function input(text?: string, extra: Partial<SmartDecisionInput> = {}): SmartDecisionInput {
  return {
    config: {
      allowed_strategies: ["LIGHT_FOLLOWUP", "SOFT_CLOSE"],
    } as SmartDecisionInput["config"],
    control: {} as SmartDecisionInput["control"],
    contactName: null,
    objective: "Acompanhar proposta",
    deadlineAt: null,
    recentMessages: text ? [{ direction: "inbound", type: "text", text, at }] : [],
    memorySummary: null,
    pendingCommitments: [],
    recentStrategies: [],
    attemptsThisWeek: 0,
    postQuoteContact: 1,
    ...extra,
  };
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(at));
  gateway.mockReset();
  gateway.mockResolvedValue({
    data: {
      action: "send",
      strategy: "LIGHT_FOLLOWUP",
      message: "Texto livre da IA que não será enviado sem restrições",
      confidence: 0.9,
      wait_hours: 0,
      next_responsible: "customer",
    },
  });
});
afterEach(() => vi.useRealTimers());
async function decide(value: SmartDecisionInput) {
  const result = await decideNextStep({} as never, value);
  if (result.action === "send") {
    if (!result.message) throw new Error("Decisão sem mensagem");
    expect(
      reviewMessage({
        message: result.message,
        contactName: null,
        previousOutbound: value.recentMessages
          .filter((m) => m.direction === "outbound")
          .map((m) => m.text ?? ""),
        inboundTexts: value.recentMessages
          .filter((m) => m.direction === "inbound")
          .map((m) => m.text ?? ""),
        memorySummary: value.memorySummary,
        sensitivePhase: false,
        neutralFollowUp: true,
      }).verdict,
    ).toBe("ok");
  }
  return result;
}
describe("commercial strategy through real decision and quality", () => {
  it("without history offers comparison, one question and morning greeting", async () => {
    const result = await decide(input());
    expect(result.action).toBe("send");
    expect(result.message).toContain("comparar os principais pontos?");
    expect(result.message).toMatch(/^Bom dia!/);
    expect(result.message?.match(/\?/g)).toHaveLength(1);
  });
  it("partial history does not invent wife or price", async () => {
    const result = await decide(
      input(undefined, {
        recentMessages: [{ direction: "outbound", type: "text", text: "Segue o material", at }],
      }),
    );
    expect(result.action).toBe("send");
    expect(result.message).not.toMatch(/esposa|marido|preço|faixa|redução/i);
  });
  it("AI memory alone never proves spouse or price objection", async () => {
    const value = input(undefined, {
      memorySummary: "Esposa decide e preço caro, interpretação automática sem confirmação",
    });
    expect(commercialSituation(value).situation).toBe("unknown");
    expect((await decide(value)).message).not.toMatch(/esposa|faixa|caro/i);
  });
  it("confirmed comparison asks the criterion, not generic comparison again", async () => {
    expect((await decide(input("Estou comparando com outra proposta"))).message).toContain(
      "pesando mais",
    );
  });
  it("confirmed joint decision asks a pending point only after its deadline", async () => {
    const value = input("Vou conversar com minha esposa", { postQuoteContact: 2 });
    expect((await decide(value)).message).toContain("conversa de vocês");
    expect(
      commercialPostQuoteDecision(
        {
          ...value,
          pendingCommitments: [
            {
              responsible: "customer",
              description: "Conversa com esposa segunda",
              due_at: "2026-12-07T18:00:00Z",
            },
          ],
        },
        ["LIGHT_FOLLOWUP"],
      ).action,
    ).toBe("wait");
  });
  it("confirmed price objection delegates a concrete action without promising reduction", async () => {
    const result = await decide(input("Está caro, não cabe no orçamento"));
    expect(result).toMatchObject({ action: "handoff", handoffKind: "price", message: null });
    expect(result.reason).toContain("faixa confortável");
    expect(result.reason).toContain("sem prometer redução");
  });
  it("price keyword alone does not prove an objection", () => {
    expect(commercialSituation(input("Gostei do valor")).situation).toBe("unknown");
  });
  it("a technical fact and a negated objection do not become customer questions or objections", () => {
    expect(
      commercialSituation(
        input(undefined, { postQuoteContextNote: "Enviei a tabela de carência do plano" }),
      ).situation,
    ).toBe("unknown");
    expect(commercialSituation(input("Não achei caro")).situation).toBe("unknown");
    expect(commercialSituation(input("Não quero contratar agora")).situation).not.toBe("closing");
  });
  it("thanks is not closing and AI failure can fall back neutrally", async () => {
    gateway.mockRejectedValue(new Error("offline"));
    expect(await decide(input("Obrigado!"))).toMatchObject({ action: "send" });
  });
  it("AI cannot complete a cycle by mistaking thanks for a purchase", async () => {
    gateway.mockResolvedValue({
      data: {
        action: "complete",
        strategy: "none",
        confidence: 1,
        wait_hours: 0,
        next_responsible: "none",
        reason: "Comprou",
      },
    });
    expect(await decide(input("Obrigado!"))).toMatchObject({ action: "send" });
  });
  it("intent to purchase hands to the human, no generic pitch", async () => {
    expect(await decide(input("Quero contratar"))).toMatchObject({
      action: "handoff",
      handoffKind: "closing",
      message: null,
    });
  });
  it("technical question requires a concrete human action", async () => {
    const result = await decide(input("Qual a carência?"));
    expect(result).toMatchObject({ action: "handoff", handoffKind: "technical" });
    expect(result.reason).toContain("esclarecer");
  });
  it("human promise is never replaced with a pitch", async () => {
    const result = await decide(
      input("Bom dia", {
        pendingCommitments: [
          { responsible: "human", description: "Revisar opção por valor", due_at: null },
        ],
      }),
    );
    expect(result.action).toBe("handoff");
    expect(result.reason).toContain("Revisar opção por valor");
  });
  it("specific callback remains waiting until the given time", async () => {
    expect(
      await decide(
        input("Me chama segunda", {
          pendingCommitments: [
            { responsible: "customer", description: "Segunda 15h", due_at: "2026-12-07T18:00:00Z" },
          ],
        }),
      ),
    ).toMatchObject({ action: "wait", message: null });
  });
  it("conflicting evidence requires reanalysis rather than presuming objection", async () => {
    expect(
      await decide(
        input("Estou comparando propostas", { postQuoteContextNote: "Cliente achou caro" }),
      ),
    ).toMatchObject({ action: "handoff", message: null });
    expect(
      commercialSituation(
        input("Estou comparando propostas", { postQuoteContextNote: "Cliente achou caro" }),
      ).situation,
    ).toBe("conflicting");
  });
  it("opt-out completes without a loss reason or extra message", async () => {
    expect(await decide(input("Não quero mais interesse, pode parar"))).toMatchObject({
      action: "complete",
      message: null,
    });
  });
  it("silence is not refusal and eight is a ceiling, not a target", async () => {
    expect((await decide(input())).action).toBe("send");
    expect((await decide(input(undefined, { postQuoteContact: 9 }))).action).toBe("complete");
  });
  it("does not repeat the comparison intent even with different wording", async () => {
    const result = await decide(
      input(undefined, {
        postQuoteContact: 2,
        recentMessages: [
          {
            direction: "outbound",
            type: "text",
            text: "Quer ajuda para comparar os pontos das propostas?",
            at,
          },
        ],
      }),
    );
    expect(result.action).toBe("send");
    expect(result.message).not.toMatch(/compar/i);
  });
  it("avoids repeating recent literal pitches", async () => {
    const first = await decide(input());
    const second = await decide(
      input(undefined, {
        postQuoteContact: 2,
        recentMessages: [{ direction: "outbound", type: "text", text: first.message, at }],
      }),
    );
    expect(second.message).not.toBe(first.message);
    expect(second.reason).not.toContain("Objetivo deste contato: compare_help");
  });
  it("AI failure with a real unanswered question stays human", async () => {
    gateway.mockRejectedValue(new Error("offline"));
    expect(await decide(input("Você recebeu meus documentos?"))).toMatchObject({
      action: "handoff",
      message: null,
    });
  });
  it("rejects multiple questions or a commercial promise at the same gate", () => {
    for (const text of ["Conseguiu ver? Quer contratar?", "Posso garantir redução no plano?"]) {
      expect(
        reviewMessage({
          message: text,
          contactName: null,
          previousOutbound: [],
          inboundTexts: [],
          memorySummary: null,
          sensitivePhase: false,
          neutralFollowUp: true,
        }).verdict,
      ).toBe("reject");
    }
  });
  it("uses São Paulo afternoon rather than the server clock", async () => {
    vi.setSystemTime(new Date("2026-12-04T18:00:00Z"));
    expect((await decide(input())).message).toMatch(/^Boa tarde!/);
  });
});
describe("generic service completion never resolves hard locks", () => {
  const base = {
    handoffKind: null,
    unknownMedia: false,
    customerAwaitingReply: false,
    commitments: [],
  };
  it("keeps a human promise", () =>
    expect(
      serviceCompletionBlock({
        ...base,
        commitments: [
          { responsible: "human", commitment_type: "promise", description: "Revisar valor" },
        ],
      }),
    ).toContain("Revisar valor"));
  it("keeps ambiguous dates", () =>
    expect(
      serviceCompletionBlock({
        ...base,
        commitments: [
          { responsible: "customer", commitment_type: "date_review", description: "Dia 32" },
        ],
      }),
    ).toContain("Dia 32"));
  it("keeps low confidence", () =>
    expect(serviceCompletionBlock({ ...base, handoffKind: "low_confidence" })).not.toBeNull());
  it("keeps unreadable media", () =>
    expect(serviceCompletionBlock({ ...base, unknownMedia: true })).not.toBeNull());
  it("keeps a customer waiting for a reply", () =>
    expect(serviceCompletionBlock({ ...base, customerAwaitingReply: true })).not.toBeNull());
});

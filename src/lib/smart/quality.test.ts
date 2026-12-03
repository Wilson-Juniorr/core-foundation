import { describe, expect, it } from "vitest";
import { reviewMessage } from "./quality.server";

const base = {
  contactName: null,
  previousOutbound: [],
  inboundTexts: [],
  memorySummary: null,
  sensitivePhase: false,
};

describe("qualidade do follow-up neutro", () => {
  const message = "Olá! Passando para acompanhar a análise da cotação. Posso ajudar com as opções?";

  it("não exige âncora inexistente no pós-cotação sem histórico", () => {
    expect(reviewMessage({ ...base, message, neutralFollowUp: true }).verdict).toBe("ok");
  });

  it("mantém a exigência de contexto fora do modo neutro", () => {
    expect(
      reviewMessage({
        ...base,
        message,
        inboundTexts: [
          "Quero comparar cobertura, carência e hospitais antes de decidir com calma junto com minha esposa durante esta semana",
        ],
      }).verdict,
    ).toBe("review");
  });

  it("usa o resumo confirmado como contexto", () => {
    expect(
      reviewMessage({
        ...base,
        message: "Podemos revisar a opção para sua esposa participar da decisão?",
        contextNote: "Cliente vai conversar com a esposa",
        neutralFollowUp: true,
      }).verdict,
    ).toBe("ok");
  });

  it("não libera preço ou desconto inventado no modo neutro", () => {
    for (const text of [
      "A proposta fica por R$ 299 por mês.",
      "Consigo 10% de desconto para você.",
    ])
      expect(reviewMessage({ ...base, message: text, neutralFollowUp: true }).verdict).toBe(
        "reject",
      );
  });
});

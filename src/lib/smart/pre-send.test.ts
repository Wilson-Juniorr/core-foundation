import { describe, expect, it } from "vitest";
import { evaluatePreSend, type PreSendSnapshot } from "./rules";

const now = new Date("2026-12-03T13:00:00Z");
const generatedAt = new Date("2026-12-03T12:00:00Z");
function base(extra: Partial<PreSendSnapshot> = {}): PreSendSnapshot {
  return {
    now,
    generatedAt,
    actionContextVersion: 1,
    currentContextVersion: 1,
    controlOwner: "ai",
    lastHumanMessageAt: null,
    lastInboundAt: null,
    humanCooldownUntil: null,
    pressureScore: 0,
    maxPressure: 70,
    audioContextUnknown: false,
    opportunityClosed: false,
    pendingCommitmentDueAt: null,
    conflictingRun: false,
    requiresApproval: false,
    confidence: 0.9,
    confidenceMin: 0.6,
    approvedAt: null,
    postQuote: false,
    ...extra,
  };
}

describe("pré-envio inteligente", () => {
  it("aprovação desta versão resolve confiança e áudio revisados sem repetir aprovação", () => {
    expect(
      evaluatePreSend(base({ audioContextUnknown: true, confidence: 0.1, approvedAt: generatedAt }))
        .verdict,
    ).toBe("send");
  });

  it("aprovação anterior ao texto novo não libera a versão alterada", () => {
    expect(
      evaluatePreSend(base({ confidence: 0.1, approvedAt: new Date("2026-12-03T11:00:00Z") }))
        .verdict,
    ).toBe("approval");
  });

  it("mídia antiga não trava pós-cotação neutro, mas continua travando fluxo genérico", () => {
    expect(evaluatePreSend(base({ audioContextUnknown: true, postQuote: true })).verdict).toBe(
      "send",
    );
    expect(evaluatePreSend(base({ audioContextUnknown: true })).verdict).toBe("approval");
  });

  it("mantém contexto novo, aprovação explícita e compromisso futuro como travas", () => {
    expect(evaluatePreSend(base({ currentContextVersion: 2 })).verdict).toBe("stale");
    expect(evaluatePreSend(base({ requiresApproval: true })).verdict).toBe("approval");
    expect(
      evaluatePreSend(base({ pendingCommitmentDueAt: new Date("2026-12-04T13:00:00Z") })).verdict,
    ).toBe("defer");
  });
});

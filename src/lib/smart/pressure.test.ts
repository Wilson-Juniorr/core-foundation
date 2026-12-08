import { describe, expect, it } from "vitest";
import { pressureCounts } from "./pressure";
import { computePressure } from "./rules";

const quote = [
  { sent_at: "2026-12-04T00:09:10Z", message_type: "text" },
  { sent_at: "2026-12-04T00:11:04Z", message_type: "document" },
  { sent_at: "2026-12-04T00:11:05Z", message_type: "document" },
  { sent_at: "2026-12-04T00:13:05Z", message_type: "audio" },
];

describe("pressão conta contatos, não mensagens", () => {
  it("caso real: cotação em quatro mensagens seguidas é um contato só", () => {
    expect(pressureCounts(quote, "2026-12-03T23:38:25Z")).toEqual({
      outboundTouches: 1,
      unansweredTouches: 1,
      audioTouches: 1,
    });
  });

  it("a cotação enviada há dias não estoura o limite de 70", () => {
    const counts = pressureCounts(quote, "2026-12-03T23:38:25Z");
    const pressure = computePressure({
      outboundLast7d: counts.outboundTouches,
      unansweredAttempts: counts.unansweredTouches,
      audioLast7d: counts.audioTouches,
      hoursSinceLastOutbound: 110,
      hasPendingCustomerCommitment: false,
      negativeSignals: 1,
    });
    expect(pressure.score).toBeLessThan(70);
  });

  it("contatos em dias diferentes continuam somando, e insistência sem resposta pesa", () => {
    const rows = [1, 2, 3, 4, 5].map((day) => ({
      sent_at: `2026-12-0${day}T13:00:00Z`,
      message_type: "text",
    }));
    const counts = pressureCounts(rows, null);
    expect(counts).toEqual({ outboundTouches: 5, unansweredTouches: 5, audioTouches: 0 });
    const pressure = computePressure({
      outboundLast7d: counts.outboundTouches,
      unansweredAttempts: counts.unansweredTouches,
      audioLast7d: 0,
      hoursSinceLastOutbound: 2,
      hasPendingCustomerCommitment: false,
      negativeSignals: 0,
    });
    expect(pressure.score).toBeGreaterThan(70);
  });

  it("só conta como sem resposta o que foi enviado depois da última fala do cliente", () => {
    const counts = pressureCounts(
      [...quote, { sent_at: "2026-12-05T15:00:00Z", message_type: "text" }],
      "2026-12-04T02:19:58Z",
    );
    expect(counts.outboundTouches).toBe(2);
    expect(counts.unansweredTouches).toBe(1);
  });

  it("sem mensagens ou com data inválida não quebra", () => {
    expect(pressureCounts([], null)).toEqual({
      outboundTouches: 0,
      unansweredTouches: 0,
      audioTouches: 0,
    });
    expect(pressureCounts(quote, "data ruim").unansweredTouches).toBe(1);
  });
});

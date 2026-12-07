import { describe, expect, it } from "vitest";
import { loadCustomerBurstText } from "./customer-burst.server";
import { customerOwedReply } from "./handoff";

type MediaState = "ready" | "partial" | "failed" | "processing";
function database(state: MediaState, text: string) {
  const chain = {
    select: () => chain,
    eq: () => chain,
    order: () => chain,
    limit: async () => ({
      error: null,
      data: [
        {
          direction: "inbound",
          message_type: "text",
          text_content: "Obrigada",
          metadata: {},
          media_mime_type: null,
          media_filename: null,
        },
        {
          direction: "inbound",
          message_type: "audio",
          text_content: null,
          metadata: { media_context: { status: state, text } },
          media_mime_type: "audio/ogg",
          media_filename: null,
        },
      ],
    }),
  };
  return { from: () => chain };
}
describe("respostas seguidas incluem a evidência de mídia, nunca só a legenda", () => {
  it("pergunta transcrita antes do agradecimento mantém a dívida humana", async () => {
    const burst = await loadCustomerBurstText(
      database("ready", "Qual o valor?") as never,
      "synthetic",
    );
    expect(burst).toContain("Qual o valor?");
    expect(customerOwedReply(burst)).toBe(true);
  });
  it("aviso de análise integralmente transcrito não vira dúvida por causa do rótulo da mídia", async () => {
    const burst = await loadCustomerBurstText(
      database("ready", "Vou analisar com calma") as never,
      "synthetic",
    );
    expect(burst).toBe("Vou analisar com calma\nObrigada");
    expect(customerOwedReply(burst)).toBe(false);
  });
  it.each(["partial", "failed", "processing"] as const)(
    "mídia %s não é presumida lida",
    async (state) => {
      const burst = await loadCustomerBurstText(
        database(state, "Vou analisar") as never,
        "synthetic",
      );
      expect(burst).toBeNull();
      expect(customerOwedReply(burst)).toBe(true);
    },
  );
  it("erro de consulta não transforma falta de evidência em conversa encerrada", async () => {
    const chain = {
      select: () => chain,
      eq: () => chain,
      order: () => chain,
      limit: async () => ({ data: null, error: { message: "synthetic read failure" } }),
    };
    await expect(
      loadCustomerBurstText({ from: () => chain } as never, "synthetic"),
    ).rejects.toThrow("synthetic read failure");
  });
});

import { describe, expect, it } from "vitest";
import { activeClassicFlows, canStartClassicFlow } from "./classic-start";

describe("entrada de fluxos clássicos", () => {
  it("aceita o contrato projetado clássico e rejeita kind diferente sem inferir pelo nome", () => {
    expect(
      activeClassicFlows([
        { id: "classic", is_active: true, kind: "classic" },
        { id: "projected", is_active: true },
        { id: "smart", is_active: true, kind: "smart" },
        { id: "inactive", is_active: false, kind: "classic" },
      ]).map((flow) => flow.id),
    ).toEqual(["classic", "projected"]);
  });
  it("exige seleção disponível, não recência da conversa", () => {
    const input = { selected: true, canContact: true, pending: false, protectedRun: false };
    expect(canStartClassicFlow(input)).toBe(true);
    expect(canStartClassicFlow({ ...input, selected: false })).toBe(false);
    expect(canStartClassicFlow({ ...input, canContact: false })).toBe(false);
    expect(canStartClassicFlow({ ...input, pending: true })).toBe(false);
  });
  it("não permite substituir um acompanhamento inteligente pelo modal clássico", () => {
    expect(
      canStartClassicFlow({ selected: true, canContact: true, pending: false, protectedRun: true }),
    ).toBe(false);
  });
});

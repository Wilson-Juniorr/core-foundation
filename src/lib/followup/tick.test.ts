import { describe, expect, it, vi } from "vitest";
import { runTickStages } from "./tick";

describe("agendador de follow-up", () => {
  it("uma falha não impede recuperação, avaliação ou retomada das outras etapas", async () => {
    const calls: string[] = [];
    const result = await runTickStages([
      [
        "dispatch",
        async () => {
          calls.push("dispatch");
          throw new Error("falha");
        },
      ],
      [
        "evaluation",
        async () => {
          calls.push("evaluation");
          return { evaluated: 2 };
        },
      ],
      [
        "returns",
        async () => {
          calls.push("returns");
          return { returned: 1 };
        },
      ],
    ]);
    expect(calls).toEqual(["dispatch", "evaluation", "returns"]);
    expect(result.errors).toEqual(["dispatch"]);
    expect(result.results["evaluation"]).toEqual({ evaluated: 2 });
  });

  it("mantém ordem determinística e não duplica etapas na mesma passagem", async () => {
    const dispatch = vi.fn(async () => ({ claimed: 0 }));
    const first = await runTickStages([["dispatch", dispatch]]);
    const second = await runTickStages([["dispatch", dispatch]]);
    expect(first.errors).toEqual([]);
    expect(second.errors).toEqual([]);
    expect(dispatch).toHaveBeenCalledTimes(2); // uma por tick, nunca em loop interno
  });
});

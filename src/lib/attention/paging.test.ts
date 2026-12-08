import { describe, expect, it } from "vitest";
import { chunk, fetchAllPages } from "./paging";

// Regra: uma pendência que deixou de existir é encerrada mesmo quando há mais de mil abertas.
describe("leitura completa das pendências", () => {
  it("lê todas as páginas, não só as primeiras mil linhas", async () => {
    const all = Array.from({ length: 2350 }, (_, index) => index);
    const calls: Array<[number, number]> = [];
    const rows = await fetchAllPages(async (from, to) => {
      calls.push([from, to]);
      return all.slice(from, to + 1);
    });
    expect(rows).toHaveLength(2350);
    expect(calls).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });
  it("para quando a página vem vazia em múltiplo exato", async () => {
    const all = Array.from({ length: 2000 }, (_, index) => index);
    const rows = await fetchAllPages(async (from, to) => all.slice(from, to + 1));
    expect(rows).toHaveLength(2000);
  });
  it("divide listas grandes em lotes", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 2)).toEqual([]);
  });
});

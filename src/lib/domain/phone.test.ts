import { describe, expect, it } from "vitest";
import { phoneVariants } from "./phone";

describe("phoneVariants", () => {
  it("trata o celular com e sem o nono dígito como o mesmo número", () => {
    expect(phoneVariants("+55 61 99190-0000")).toEqual(["+5561991900000", "+556191900000"]);
    expect(phoneVariants("+556191900000")).toEqual(["+556191900000", "+5561991900000"]);
  });

  it("não inventa nono dígito para telefone fixo", () => {
    expect(phoneVariants("+551133334444")).toEqual(["+551133334444"]);
  });

  it("mantém números de outros países e entradas vazias como estão", () => {
    expect(phoneVariants("+14155550100")).toEqual(["+14155550100"]);
    expect(phoneVariants("")).toEqual([]);
    expect(phoneVariants(null)).toEqual([]);
  });
});

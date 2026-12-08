import { describe, expect, it } from "vitest";
import { phoneSearchDigits, phoneVariants } from "./phone";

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

describe("phoneSearchDigits", () => {
  it("busca o número digitado com nono dígito também na escrita sem ele", () => {
    expect(phoneSearchDigits("(61) 99190-0000")).toEqual(["61991900000", "6191900000"]);
    expect(phoneSearchDigits("+55 61 9190-0000")).toEqual(["556191900000", "61991900000"]);
    expect(phoneSearchDigits("99190-0000")).toEqual(["991900000", "91900000"]);
  });

  it("não cria alternativa para trechos curtos ou telefone fixo", () => {
    expect(phoneSearchDigits("9190")).toEqual(["9190"]);
    expect(phoneSearchDigits("(11) 3333-4444")).toEqual(["1133334444"]);
    expect(phoneSearchDigits("11")).toEqual([]);
  });
});

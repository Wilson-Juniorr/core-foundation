import { describe, expect, it } from "vitest";
import {
  formatDate,
  formatDateTime,
  fromDateTimeInputValue,
  toDateTimeInputValue,
} from "./datetime";

// Regra: toda data aparece no horário de São Paulo, em qualquer aparelho.
describe("datas no horário de São Paulo", () => {
  it("mostra 13:00 UTC como 10:00", () => {
    expect(formatDateTime("2026-12-10T13:00:00Z")).toBe("10/12/2026 às 10:00");
  });
  it("uma data logo após a meia-noite UTC ainda é o dia anterior em São Paulo", () => {
    expect(formatDate("2026-12-10T01:30:00Z")).toBe("09/12/2026");
    expect(formatDateTime("2026-12-10T01:30:00Z")).toBe("09/12/2026 às 22:30");
  });
  it("o campo de data e hora lê e grava o mesmo instante", () => {
    expect(toDateTimeInputValue("2026-12-10T13:00:00Z")).toBe("2026-12-10T10:00");
    expect(fromDateTimeInputValue("2026-12-10T10:00")).toBe("2026-12-10T13:00:00.000Z");
    expect(fromDateTimeInputValue("")).toBeNull();
  });
  it("valores vazios ou inválidos viram traço", () => {
    expect(formatDateTime(null)).toBe("—");
    expect(formatDateTime("nada")).toBe("—");
  });
});

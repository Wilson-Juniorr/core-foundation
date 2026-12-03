import { describe, expect, it } from "vitest";
import { contactSearchFilter } from "./contact-search";

describe("busca de clientes", () => {
  it.each(["(11) 95804-7450", "11 95804-7450", "95804-7450", "+55 11 95804-7450"])(
    "busca telefone formatado pelos dígitos: %s",
    (input) => {
      const filter = contactSearchFilter(input)!;
      const digits = input.replace(/\D/g, "");
      expect(filter).toContain(`phone.ilike."%${digits}%"`);
      expect(filter).not.toContain(`phone.ilike.${input}`);
    },
  );

  it("aceita parte do número sem presumir DDD ou país", () => {
    expect(contactSearchFilter("958047450")).toContain('phone.ilike."%958047450%"');
  });

  it("preserva nome e e-mail e protege curingas e sintaxe do filtro", () => {
    const filter = contactSearchFilter("Ana (SP), 50%_\\")!;
    expect(filter).toContain("name.ilike.");
    expect(filter).toContain("email.ilike.");
    expect(filter).toContain("50\\\\%\\\\_");
    expect(filter).not.toContain("phone.ilike");
  });

  it("não cria ramo de telefone sem dígitos suficientes nem busca vazia", () => {
    expect(contactSearchFilter("(11)")).not.toContain("phone.ilike");
    expect(contactSearchFilter("  ")).toBeNull();
  });
});

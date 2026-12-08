import { phoneSearchDigits } from "./phone";

/** Monta busca compatível com telefones normalizados e filtros PostgREST. */
function likePattern(value: string): string {
  const escaped = value.trim().replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
  return JSON.stringify(`%${escaped}%`);
}

export function contactSearchFilter(raw: string): string | null {
  const search = raw.trim();
  if (!search) return null;

  const filters = [`name.ilike.${likePattern(search)}`, `email.ilike.${likePattern(search)}`];
  const digits = search.replace(/\D/g, "");
  // Telefone é pesquisado por dígitos parciais: o cadastro pode ter +55 e a
  // busca pode vir com parênteses, espaços ou hífens. Não inferimos DDD/país.
  if (digits.length >= 3 && /^[\d\s()+.\-+/]+$/.test(search)) {
    for (const value of phoneSearchDigits(search))
      filters.push(`phone.ilike.${likePattern(value)}`);
  }
  return filters.join(",");
}

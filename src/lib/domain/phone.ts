/**
 * Utilitário central de telefone.
 *
 * Toda a aplicação (CRM e WhatsApp) deve passar por aqui: normalizamos para
 * E.164 sempre que houver informação suficiente e mantemos os dígitos
 * digitados quando não for possível inferir país/DDD.
 */

const DEFAULT_COUNTRY_CODE = "55";

export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;

  const trimmed = raw.trim();
  if (trimmed === "") return null;

  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  if (digits === "") return null;

  if (hasPlus) return `+${digits}`;

  // Números brasileiros locais têm 10 (fixo) ou 11 (celular) dígitos com DDD.
  if (digits.length === 10 || digits.length === 11) {
    return `+${DEFAULT_COUNTRY_CODE}${digits}`;
  }

  return `+${digits}`;
}

/**
 * O WhatsApp identifica muitos celulares brasileiros sem o nono dígito, enquanto
 * o cadastro costuma tê-lo. As duas escritas são o mesmo número: toda busca de
 * conversa ou cliente por telefone deve aceitar ambas.
 */
export function phoneVariants(value: string | null | undefined): string[] {
  const phone = normalizePhone(value);
  if (!phone) return [];
  const match = /^\+55(\d{2})(\d{8,9})$/.exec(phone);
  if (!match) return [phone];
  const ddd = match[1] ?? "";
  const subscriber = match[2] ?? "";
  if (subscriber.length === 9 && subscriber.startsWith("9")) {
    return [phone, `+55${ddd}${subscriber.slice(1)}`];
  }
  // Fixos começam de 2 a 5: só celulares ganham o nono dígito.
  if (subscriber.length === 8 && /^[6-9]/.test(subscriber)) {
    return [phone, `+55${ddd}9${subscriber}`];
  }
  return [phone];
}

/**
 * Sequências de dígitos para buscar um telefone digitado em qualquer formato,
 * incluindo a escrita sem (ou com) o nono dígito que o WhatsApp registra.
 */
export function phoneSearchDigits(search: string): string[] {
  const digits = search.replace(/\D/g, "");
  if (digits.length < 3) return [];
  const local = digits.length >= 12 && digits.startsWith("55") ? digits.slice(2) : digits;
  const third = local[2] ?? "";
  let alternate: string | null = null;
  if (local.length === 11 && third === "9") alternate = local.slice(0, 2) + local.slice(3);
  else if (local.length === 10 && /[6-9]/.test(third))
    alternate = `${local.slice(0, 2)}9${local.slice(2)}`;
  else if (local.length === 9 && local.startsWith("9")) alternate = local.slice(1);
  return alternate ? [digits, alternate] : [digits];
}

export function formatPhone(value: string | null | undefined): string {
  if (!value) return "—";

  const match = /^\+55(\d{2})(\d{4,5})(\d{4})$/.exec(value);
  if (match) return `(${match[1]}) ${match[2]}-${match[3]}`;

  return value;
}

/**
 * Provedores de WhatsApp trabalham com o número somente em dígitos
 * (ex.: 5511999999999), sem "+" e sem sufixos.
 */
export function toProviderNumber(value: string | null | undefined): string | null {
  const normalized = normalizePhone(value);
  if (!normalized) return null;
  const digits = normalized.replace(/\D/g, "");
  return digits === "" ? null : digits;
}

/**
 * Um número só é utilizável no WhatsApp quando tem tamanho plausível de E.164
 * (país + DDD + assinante). Evita tentar enviar para dígitos incompletos.
 */
export function isSendablePhone(value: string | null | undefined): boolean {
  const digits = toProviderNumber(value);
  if (!digits) return false;
  return digits.length >= 10 && digits.length <= 15;
}

/**
 * Extrai o telefone de um identificador de chat do WhatsApp
 * (ex.: 5511999999999@s.whatsapp.net, 5511999999999@c.us).
 * Grupos e broadcasts não possuem telefone individual.
 */
export function phoneFromChatId(chatId: string | null | undefined): string | null {
  if (!chatId) return null;
  const [rawUser] = chatId.split("@");
  if (!rawUser) return null;
  if (chatId.includes("@g.us") || chatId.includes("broadcast")) return null;
  const digits = rawUser.split(":")[0]?.replace(/\D/g, "") ?? "";
  if (digits.length < 8) return null;
  return `+${digits}`;
}

/** Monta o identificador de chat individual a partir de um telefone. */
export function chatIdFromPhone(value: string | null | undefined): string | null {
  const digits = toProviderNumber(value);
  return digits ? `${digits}@s.whatsapp.net` : null;
}

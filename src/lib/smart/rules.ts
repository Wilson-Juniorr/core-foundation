/**
 * Smart Flow — regras puras e auditáveis.
 *
 * Nada aqui toca banco, rede ou IA: são funções determinísticas usadas pelo
 * decisor, pelo pré-check de envio e pelos testes automatizados.
 */

import { DEFAULT_TIMEZONE, zonedParts } from "@/lib/followup/time";
import { addBusinessDays, parseRelativeDays, toBusinessDay } from "./business-calendar";
import type { CommitmentResponsible, SmartStrategy, LossReason } from "./types";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/* ------------------------- calendário no fuso local ------------------------ */

/**
 * Instante UTC correspondente a um horário de parede no fuso informado.
 * Convergimos por aproximação (duas passagens cobrem horário de verão).
 */
export function zonedInstant(
  parts: { year: number; month: number; day: number; hour: number; minute: number },
  timezone: string = DEFAULT_TIMEZONE,
): Date {
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, 0, 0);
  let guess = new Date(asUtc);
  for (let pass = 0; pass < 2; pass += 1) {
    const local = zonedParts(guess, timezone);
    const localAsUtc = Date.UTC(
      local.year,
      local.month - 1,
      local.day,
      local.hour,
      local.minute,
      0,
      0,
    );
    guess = new Date(guess.getTime() + (asUtc - localAsUtc));
  }
  return guess;
}

/** Próxima ocorrência de um dia da semana (0=domingo) no fuso, às HH:MM. */
export function nextWeekday(
  from: Date,
  weekday: number,
  hour: number,
  timezone: string = DEFAULT_TIMEZONE,
): Date {
  for (let offset = 1; offset <= 7; offset += 1) {
    const candidate = new Date(from.getTime() + offset * DAY_MS);
    const parts = zonedParts(candidate, timezone);
    const dow = new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
    if (dow === weekday) {
      return zonedInstant({ ...parts, hour, minute: 0 }, timezone);
    }
  }
  return new Date(from.getTime() + 7 * DAY_MS);
}

export function atLocalHour(
  from: Date,
  dayOffset: number,
  hour: number,
  timezone: string = DEFAULT_TIMEZONE,
): Date {
  const target = new Date(from.getTime() + dayOffset * DAY_MS);
  const parts = zonedParts(target, timezone);
  return zonedInstant({ ...parts, hour, minute: 0 }, timezone);
}

/* --------------------------- extrator de promessas -------------------------- */

/** Compromisso-barreira: data inválida/ambígua aguardando revisão do consultor. */
export const DATE_REVIEW_TYPE = "date_review";

export interface ExtractedCommitment {
  commitment_type: string;
  responsible: CommitmentResponsible;
  description: string;
  due_at: string | null;
  due_window_end: string | null;
  is_ambiguous: boolean;
  confidence: number;
  dedupe_key: string;
}

const WEEKDAYS: Array<{ re: RegExp; day: number; label: string }> = [
  { re: /\b(domingo)\b/i, day: 0, label: "domingo" },
  { re: /\b(segunda(-|\s)?feira|segunda)\b/i, day: 1, label: "segunda" },
  { re: /\b(ter(ç|c)a(-|\s)?feira|ter(ç|c)a)\b/i, day: 2, label: "terça" },
  { re: /\b(quarta(-|\s)?feira|quarta)\b/i, day: 3, label: "quarta" },
  { re: /\b(quinta(-|\s)?feira|quinta)\b/i, day: 4, label: "quinta" },
  { re: /\b(sexta(-|\s)?feira|sexta)\b/i, day: 5, label: "sexta" },
  { re: /\b(s(á|a)bado)\b/i, day: 6, label: "sábado" },
];

const THIRD_PARTY_RE =
  /\b(meu|minha)\s+(marido|esposa|esposo|mulher|s(ó|o)cio|s(ó|o)cia|patr(ã|a)o|chefe|contador|filho|filha|pai|m(ã|a)e|fam(í|i)lia)\b/i;

const PART_OF_DAY: Array<{ re: RegExp; hour: number; label: string }> = [
  { re: /\bde\s+manh(ã|a)\b|\bpela\s+manh(ã|a)\b/i, hour: 9, label: "de manhã" },
  { re: /\b(de|à|a)\s+tarde\b/i, hour: 15, label: "à tarde" },
  { re: /\b(de|à|a)\s+noite\b/i, hour: 19, label: "à noite" },
];

/** Pedido vago de retorno espera no máximo isto; depois o consultor confirma. */
export const VAGUE_WINDOW_MAX_DAYS = 14;

/** Expressões vagas (texto já sem acentos e em minúsculas). */
const VAGUE_WINDOWS: Array<{ re: RegExp; days: number; label: string }> = [
  { re: /\bsemana\s+que\s+vem\b|\bproxima\s+semana\b/, days: 7, label: "semana que vem" },
  { re: /\bmes\s+que\s+vem\b|\bproximo\s+mes\b/, days: 30, label: "mês que vem" },
  { re: /\bfinal\s+do\s+mes\b/, days: 15, label: "final do mês" },
  { re: /\bdepois\s+das?\s+ferias\b/, days: 30, label: "depois das férias" },
  { re: /\bmais\s+p(a)?ra\s+frente\b/, days: 21, label: "mais para frente" },
];

/** Pistas de que a frase fala do próprio contato/decisão, não de outro assunto. */
const RETURN_REQUEST_CUE =
  /\b(me\s+(chama|liga|procura|manda|avisa|retorna|cobra|lembra)|te\s+(chamo|ligo|procuro|aviso|falo|retorno|respondo|dou\s+(um\s+)?retorno)|a\s+gente\s+(se\s+fala|conversa|ve\s+isso|retoma)|nos\s+falamos|(nos\s+)?falamos|conversamos|retom(amos|ar|o|a)|volt(o|amos|a)\s+a\s+(falar|conversar)|vejo\s+isso|vou\s+ver\s+isso|vemos\s+isso|deix(a|ar|o|emos)\s+p(a)?ra|fica\s+p(a)?ra|decid(o|imos|ir)|fech(o|amos|ar)|resolv(o|emos|er)|pens(o|ar)\s+nisso|pode\s+me\s+(chamar|procurar|ligar)|so\s+(consigo|posso|vou\s+conseguir))\b/;

/**
 * Uma expressão vaga só adia o acompanhamento quando é um pedido de retorno:
 * vem com uma pista na mesma frase, ou é a resposta inteira ("semana que vem").
 */
export function isVagueReturnRequest(lower: string, vague: RegExp): boolean {
  const sentences = lower.split(/[.!?;\n]+/).map((part) => part.trim());
  const sentence = sentences.find((part) => vague.test(part));
  if (!sentence) return false;
  if (RETURN_REQUEST_CUE.test(sentence)) return true;
  const extra = sentence
    .replace(vague, " ")
    .split(/\s+/)
    .filter((word) => word.length > 0);
  return extra.length <= 2;
}

/**
 * Releitura de uma espera vaga já registrada: continua valendo só se a mensagem de
 * origem for um pedido de retorno. Sem a mensagem, nada se conclui (mantém).
 */
export function vagueWindowStillHolds(text: string | null): boolean {
  if (!text) return true;
  const lower = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  const match = VAGUE_WINDOWS.find((item) => item.re.test(lower));
  return match ? isVagueReturnRequest(lower, match.re) : false;
}

function hashKey(input: string): string {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) hash = (hash * 31 + input.charCodeAt(i)) | 0;
  return Math.abs(hash).toString(36);
}

/**
 * Detecta compromissos em linguagem natural (pt-BR). Heurística conservadora:
 * quando a data é ambígua, devolvemos janela em vez de inventar horário.
 */
export function extractCommitments(input: {
  text: string | null;
  direction: "inbound" | "outbound";
  now: Date;
  timezone?: string;
}): ExtractedCommitment[] {
  const text = (input.text ?? "").trim();
  if (text.length < 3) return [];
  const timezone = input.timezone ?? DEFAULT_TIMEZONE;
  const lower = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  const now = input.now;
  const callbackRequested = /\bme\s+(chama|liga|manda|avisa)\b/.test(lower);
  const deadlinePromise = /\b(te\s+respondo|te\s+retorno|respondo|retorno)\s+ate\b/.test(lower);
  /** Data citada que não conseguimos interpretar com segurança: bloqueia e pede revisão. */
  const review = (why: string): ExtractedCommitment[] => [
    {
      commitment_type: DATE_REVIEW_TYPE,
      responsible: "human",
      description: `Revise a data: ${why} — “${text.slice(0, 120)}”`,
      due_at: null,
      due_window_end: null,
      is_ambiguous: true,
      confidence: 0.3,
      dedupe_key: hashKey(`${DATE_REVIEW_TYPE}|${lower}`),
    },
  ];
  const clock = /(?:as?\s+|\b)(\d{1,2})(?::|h)(\d{2})?\b/.exec(lower);
  const hour = clock ? Number(clock[1]) : null;
  const minute = clock?.[2] ? Number(clock[2]) : 0;
  if (hour !== null && (hour > 23 || minute > 59)) return review("horário inexistente");
  // Período do dia ("de manhã", "à tarde", "à noite") vale para qualquer data
  // reconhecida; um horário explícito ("às 14h25") sempre prevalece sobre ele.
  const partOfDay = PART_OF_DAY.find((part) => part.re.test(lower));
  const statedHour = hour ?? partOfDay?.hour ?? 10;
  const fullDate = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/.exec(lower);
  if (fullDate) {
    const parts = zonedParts(now, timezone);
    const day = Number(fullDate[1]),
      month = Number(fullDate[2]),
      year = Number(fullDate[3] ?? parts.year);
    const check = new Date(Date.UTC(year, month - 1, day));
    if (
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() + 1 !== month ||
      check.getUTCDate() !== day
    )
      return review("data inexistente no calendário");
  }
  // Data completa que já passou (nascimento, vigência antiga, "te mandei 03/12")
  // é informação da conversa, nunca um combinado de retorno. Sem ano, "05/01"
  // dito em dezembro é o próximo janeiro (até seis meses à frente).
  const fullDateYear = (() => {
    if (!fullDate) return null;
    const parts = zonedParts(now, timezone);
    const today = Date.UTC(parts.year, parts.month - 1, parts.day);
    const at = (year: number) => Date.UTC(year, Number(fullDate[2]) - 1, Number(fullDate[1]));
    if (fullDate[3]) return at(Number(fullDate[3])) < today ? null : Number(fullDate[3]);
    if (at(parts.year) >= today) return parts.year;
    return at(parts.year + 1) - today <= 183 * 86_400_000 ? parts.year + 1 : null;
  })();
  const usableFullDate = fullDateYear === null ? null : fullDate;
  const dayOfMonth = fullDate ? usableFullDate : /\bdia\s+(\d+)\b/i.exec(lower);
  const statedWeekday = WEEKDAYS.find((weekday) => weekday.re.test(lower));
  let calendarReference: Date | null = null;
  if (dayOfMonth) {
    const day = Number(dayOfMonth[1]);
    if (day < 1 || day > 31) return review("dia do mês inexistente");
    const parts = zonedParts(now, timezone);
    let month = usableFullDate ? Number(usableFullDate[2]) : parts.month;
    let year = usableFullDate ? (fullDateYear ?? parts.year) : parts.year;
    const validDay = () => {
      const check = new Date(Date.UTC(year, month - 1, day));
      return (
        check.getUTCFullYear() === year &&
        check.getUTCMonth() + 1 === month &&
        check.getUTCDate() === day
      );
    };
    if (!validDay()) return review("dia inexistente neste mês");
    calendarReference = zonedInstant({ year, month, day, hour: statedHour, minute }, timezone);
    if (!usableFullDate && calendarReference.getTime() < now.getTime()) {
      year += month === 12 ? 1 : 0;
      month = month === 12 ? 1 : month + 1;
      if (!validDay()) return review("dia inexistente no próximo mês");
      calendarReference = zonedInstant({ year, month, day, hour: statedHour, minute }, timezone);
    }
    // Compare the stated calendar date before shifting weekends/holidays.
    if (statedWeekday && new Date(Date.UTC(year, month - 1, day)).getUTCDay() !== statedWeekday.day)
      return review("dia da semana incompatível com a data informada");
  }

  const baseResponsible: CommitmentResponsible =
    input.direction === "inbound" ? "customer" : "human";
  const results: ExtractedCommitment[] = [];

  const push = (item: Omit<ExtractedCommitment, "dedupe_key">) => {
    const key = hashKey(
      `${item.commitment_type}|${item.responsible}|${item.due_at ?? item.due_window_end ?? "open"}`,
    );
    if (results.some((existing) => existing.dedupe_key === key)) return;
    results.push({ ...item, dedupe_key: key });
  };

  /* 1. Consulta a terceiro: "vou falar com meu marido". */
  const thirdParty = THIRD_PARTY_RE.exec(text);
  if (
    thirdParty &&
    /\b(vou|preciso|tenho que|quero)\s+(falar|conversar|ver|consultar)/i.test(lower)
  ) {
    push({
      commitment_type: "consult_third_party",
      responsible: "third_party",
      description: `Vai conversar com ${thirdParty[0]} antes de decidir`,
      due_at: null,
      // Sem outro prazo: 2 dias úteis às 15h (quinta → segunda 15h).
      due_window_end: atLocalHour(addBusinessDays(now, 2, timezone), 0, 15, timezone).toISOString(),
      is_ambiguous: true,
      confidence: 0.7,
    });
  }

  /* 2. Dia da semana: "me chama sexta". */
  let weekdayMatched = false;
  for (const weekday of WEEKDAYS) {
    // A weekday beside a calendar date describes the same commitment, not a second one.
    if (calendarReference) break;
    if (!weekday.re.test(lower)) continue;
    weekdayMatched = true;
    const responsible: CommitmentResponsible =
      /\b(me\s+chama|me\s+liga|me\s+manda|me\s+avisa)\b/i.test(lower)
        ? input.direction === "inbound"
          ? "human"
          : "human"
        : baseResponsible;
    push({
      commitment_type: "callback_on_weekday",
      responsible,
      description: `Retomar o contato na ${weekday.label}${partOfDay ? ` ${partOfDay.label}` : ""}`,
      due_at: nextWeekday(now, weekday.day, partOfDay?.hour ?? 15, timezone).toISOString(),
      due_window_end: null,
      is_ambiguous: false,
      confidence: 0.75,
    });
    break;
  }

  /* 3. Amanhã / hoje mais tarde — só quando não há data nem dia da semana citados. */
  if (calendarReference || weekdayMatched) {
    // A data explícita já carrega o período do dia; nada a acrescentar aqui.
  } else if (/\bamanh(ã|a)\b/i.test(lower)) {
    const responsible: CommitmentResponsible =
      /\b(te\s+(retorno|respondo|falo|chamo|aviso)|volto\s+a\s+falar)\b/i.test(lower)
        ? baseResponsible
        : baseResponsible;
    push({
      commitment_type: "callback_tomorrow",
      responsible,
      description: "Retorno combinado para amanhã",
      due_at: atLocalHour(now, 1, partOfDay?.hour ?? 10, timezone).toISOString(),
      due_window_end: null,
      is_ambiguous: false,
      confidence: 0.8,
    });
  } else if (
    /\b(mais\s+tarde|ainda\s+hoje)\b/i.test(lower) ||
    (PART_OF_DAY.some((part) => part.re.test(lower)) &&
      /\b(me\s+chama|te\s+chamo|te\s+falo|te\s+retorno)\b/i.test(lower))
  ) {
    push({
      commitment_type: "callback_today",
      responsible: baseResponsible,
      description: `Retorno combinado para hoje${partOfDay ? ` ${partOfDay.label}` : " mais tarde"}`,
      due_at: atLocalHour(now, 0, partOfDay?.hour ?? 18, timezone).toISOString(),
      due_window_end: null,
      is_ambiguous: !partOfDay,
      confidence: 0.65,
    });
  }

  /* 3b. Relativo: "me chama daqui 3 dias" → cai em dia útil. */
  const relDays = calendarReference || weekdayMatched ? null : parseRelativeDays(lower);
  if (relDays) {
    push({
      commitment_type: "callback_in_days",
      responsible: baseResponsible,
      description: `Retomar o contato daqui ${relDays} dia(s)`,
      due_at: atLocalHour(now, relDays, partOfDay?.hour ?? 10, timezone).toISOString(),
      due_window_end: null,
      is_ambiguous: false,
      confidence: 0.8,
    });
  }

  /* 4. Dia do mês: "recebo dia 5". */
  if (dayOfMonth && calendarReference) {
    const day = Number(dayOfMonth[1]);
    push({
      commitment_type: "date_reference",
      responsible: baseResponsible,
      description: `Data citada na conversa: dia ${day}`,
      due_at: calendarReference.toISOString(),
      due_window_end: null,
      is_ambiguous: false,
      confidence: 0.6,
    });
  }

  /* 5. Janelas vagas — nunca viram horário exato e só valem como pedido de retorno. */
  for (const item of VAGUE_WINDOWS) {
    if (!item.re.test(lower)) continue;
    // "mais pra frente quero incluir meus filhos" é contexto, não pedido de espera.
    if (!isVagueReturnRequest(lower, item.re)) break;
    push({
      commitment_type: "vague_window",
      responsible: baseResponsible,
      description: `Cliente pediu para retomar ${item.label}`,
      due_at: null,
      due_window_end: atLocalHour(
        now,
        Math.min(item.days, VAGUE_WINDOW_MAX_DAYS),
        10,
        timezone,
      ).toISOString(),
      is_ambiguous: true,
      confidence: 0.55,
    });
    break;
  }

  /* 6. Compromisso explícito do consultor. */
  if (
    results.length === 0 &&
    input.direction === "outbound" &&
    /\b(vou\s+(verificar|checar|ver|confirmar|consultar|cotar|simular)|j(á|a)\s+te\s+(retorno|falo|aviso)|te\s+(retorno|aviso|falo|mando))\b/i.test(
      lower,
    )
  ) {
    push({
      commitment_type: "seller_will_return",
      responsible: "human",
      description: "Você assumiu que retornaria com uma informação",
      due_at: /\bamanh(ã|a)\b/i.test(lower)
        ? atLocalHour(now, 1, 10, timezone).toISOString()
        : atLocalHour(now, 1, 10, timezone).toISOString(),
      due_window_end: null,
      is_ambiguous: false,
      confidence: 0.7,
    });
  }

  const dated = results.filter(
    (item) =>
      item.commitment_type !== "consult_third_party" && (item.due_at || item.due_window_end),
  );
  // Pedido de retorno/prazo sem data reconhecível: não chutamos, pedimos revisão.
  if (dated.length === 0 && (callbackRequested || deadlinePromise)) {
    if (clock) return review("horário informado sem dia reconhecível");
    const loose = /\b(depois|outro\s+dia|qualquer\s+dia|em\s+breve|logo|ate\s+(o|a)\s+\w+)\b/.test(
      lower,
    );
    if (loose || deadlinePromise) return review("prazo sem data reconhecível");
  }
  // Outro prazo explícito prevalece sobre a espera padrão de "vou ver com minha esposa".
  if (dated.length > 0) {
    for (const item of results)
      if (item.commitment_type === "consult_third_party") item.due_window_end = null;
  }

  // Retornos nunca caem em fim de semana ou feriado nacional.
  return results.map((original) => {
    const item = { ...original };
    if (callbackRequested) {
      item.responsible = input.direction === "inbound" ? "customer" : "human";
      item.commitment_type = "requested_callback";
    }
    const reference = item.due_at ?? item.due_window_end;
    if (deadlinePromise && reference && item.commitment_type !== "consult_third_party") {
      // "Te respondo até sexta": espera o prazo acabar; retorno no próximo dia permitido às 15h.
      item.commitment_type = "customer_deadline";
      const parts = zonedParts(new Date(reference), timezone);
      const dayAfter = zonedInstant({ ...parts, hour: 15, minute: 0 }, timezone);
      item.due_at = new Date(dayAfter.getTime() + DAY_MS).toISOString();
      item.due_window_end = null;
      item.description = `${item.description} — prazo do cliente; retorno após o prazo`;
    } else if (reference && hour !== null) {
      const parts = zonedParts(new Date(reference), timezone);
      const at = zonedInstant({ ...parts, hour: hour ?? 18, minute }, timezone).toISOString();
      if (item.due_at) item.due_at = at;
      else item.due_window_end = at;
    }
    return {
      ...item,
      due_at: item.due_at ? toBusinessDay(new Date(item.due_at), timezone).toISOString() : null,
      due_window_end: item.due_window_end
        ? toBusinessDay(new Date(item.due_window_end), timezone).toISOString()
        : null,
    };
  });
}

/* ------------------------------ sinais críticos ---------------------------- */

const CLOSING_RE =
  /\b(vamos\s+fazer|pode\s+emitir|quero\s+ess[ae]|quero\s+fechar|fechado|manda\s+(a\s+)?documenta(ç|c)(ã|a)o|como\s+(eu\s+)?pago|onde\s+(eu\s+)?assino|me\s+manda\s+(o\s+)?contrato|vamos\s+prosseguir)\b/i;

const IRRITATION_RE =
  /\b(j(á|a)\s+falei|cansei|chato|est(á|a)\s+insistindo|para\s+de\s+insistir|absurdo|ridiculo|rid(í|i)culo|n(ã|a)o\s+enche|me\s+deixa\s+em\s+paz)\b/i;

export function detectClosingSignal(text: string | null): boolean {
  return CLOSING_RE.test(text ?? "");
}

const REFUSAL_RE =
  /\b(n(ã|a)o\s+(tenho|tem)\s+(mais\s+)?interesse|sem\s+interesse|n(ã|a)o\s+quero\s+mais|desisti|desistimos|n(ã|a)o\s+vou\s+(mais\s+)?(fazer|fechar|seguir)|j(á|a)\s+(fechei|contratei|assinei)\s+(com|outro|outra)|escolhi\s+outr[ao]|fiquei\s+com\s+outr[ao]|deixa\s+pra\s+(depois|outra\s+hora)|n(ã|a)o\s+precis[oa]\s+mais|pode\s+(cancelar|encerrar)|me\s+(descadastr|remov)|para\s+de\s+me\s+mandar|n(ã|a)o\s+me\s+mande?\s+mais)\b/i;

/** Recusa explícita do cliente — dispara a fase de recuperação de objeção. */
export function detectExplicitRefusal(text: string | null): boolean {
  return REFUSAL_RE.test(text ?? "");
}

/** Classificação determinística do motivo da recusa (sem custo de IA). */
export function classifyLossReason(text: string | null): LossReason {
  const value = (text ?? "").toLowerCase();
  if (!value.trim()) return "unknown";
  if (
    /(car[oa]|pre(ç|c)o|valor|or(ç|c)amento|caro\s+demais|fora\s+do\s+meu\s+bolso|apertad)/.test(
      value,
    )
  )
    return "price";
  if (
    /(atendimento|demorou|demora|resposta|mal\s+atendid|grosseir|n(ã|a)o\s+me\s+respond)/.test(
      value,
    )
  )
    return "service";
  if (
    /(outr[ao]\s+(corretor|empresa|plano|seguradora|proposta)|j(á|a)\s+(fechei|contratei|assinei)|escolhi\s+outr|fiquei\s+com\s+outr)/.test(
      value,
    )
  )
    return "competitor";
  if (
    /(agora\s+n(ã|a)o|depois|mais\s+pra\s+frente|ano\s+que\s+vem|momento|adiar|deixa\s+pra)/.test(
      value,
    )
  )
    return "timing";
  if (
    /(n(ã|a)o\s+precis|desnecess|resolvi\s+de\s+outr|mudei\s+de\s+planos|sem\s+necessidade)/.test(
      value,
    )
  )
    return "no_need";
  return "unknown";
}

export function detectIrritation(text: string | null): boolean {
  return IRRITATION_RE.test(text ?? "");
}

/* ------------------------------ pressão acumulada ------------------------- */

export interface PressureInput {
  /** Automações e mensagens do consultor nos últimos 7 dias. */
  outboundLast7d: number;
  /** Tentativas consecutivas sem resposta do cliente. */
  unansweredAttempts: number;
  /** Áudios enviados nos últimos 7 dias. */
  audioLast7d: number;
  /** Horas desde o último contato de saída. */
  hoursSinceLastOutbound: number | null;
  /** Cliente pediu prazo / retorno futuro. */
  hasPendingCustomerCommitment: boolean;
  /** Respostas curtas ou negativas recentes. */
  negativeSignals: number;
}

export interface PressureResult {
  score: number;
  factors: Record<string, number>;
}

/** Heurística auditável: 0 = sem pressão, 100 = saturado. */
export function computePressure(input: PressureInput): PressureResult {
  const factors: Record<string, number> = {};

  factors["outbound_volume"] = Math.min(40, input.outboundLast7d * 10);
  factors["unanswered"] = Math.min(30, input.unansweredAttempts * 12);
  factors["audio_volume"] = Math.min(10, input.audioLast7d * 5);
  factors["negative_signals"] = Math.min(15, input.negativeSignals * 8);
  factors["pending_commitment"] = input.hasPendingCustomerCommitment ? 10 : 0;

  // Tempo dilui a pressão.
  const hours = input.hoursSinceLastOutbound;
  factors["recency"] = hours === null ? 0 : hours < 6 ? 15 : hours < 24 ? 8 : hours < 72 ? 0 : -10;

  const score = Object.values(factors).reduce((total, value) => total + value, 0);
  return { score: Math.max(0, Math.min(100, Math.round(score))), factors };
}

/* --------------------------- repetição de estratégia ---------------------- */

export interface StrategyUsage {
  strategy: string;
  used_at: string;
  got_reply: boolean;
}

/**
 * Estratégias que não devem ser reutilizadas agora: usadas duas vezes ou mais
 * sem resposta, ou usadas nos últimos 3 dias.
 */
export function fatiguedStrategies(usage: StrategyUsage[], now: Date): string[] {
  const counts = new Map<string, { total: number; replies: number; last: number }>();
  for (const item of usage) {
    const entry = counts.get(item.strategy) ?? { total: 0, replies: 0, last: 0 };
    entry.total += 1;
    if (item.got_reply) entry.replies += 1;
    entry.last = Math.max(entry.last, new Date(item.used_at).getTime());
    counts.set(item.strategy, entry);
  }

  const fatigued: string[] = [];
  for (const [strategy, entry] of counts) {
    const withoutReply = entry.total - entry.replies;
    if (withoutReply >= 2) fatigued.push(strategy);
    else if (now.getTime() - entry.last < 3 * DAY_MS) fatigued.push(strategy);
  }
  return fatigued;
}

export function pickAllowedStrategy(input: {
  preferred: string | null;
  allowed: string[];
  fatigued: string[];
}): SmartStrategy | null {
  const allowed = input.allowed.filter((item) => item !== "HUMAN_HANDOFF");
  if (input.preferred && allowed.includes(input.preferred)) {
    return input.preferred as SmartStrategy;
  }
  const fresh = allowed.find((item) => !input.fatigued.includes(item));
  return (fresh ?? null) as SmartStrategy | null;
}

/* ----------------------------- pré-check de envio -------------------------- */

export type PreSendVerdict = "send" | "cancel" | "defer" | "stale" | "approval";

export interface PreSendSnapshot {
  now: Date;
  /** Momento em que a mensagem foi gerada pela IA. */
  generatedAt: Date | null;
  /** Versão do contexto usada na geração. */
  actionContextVersion: number | null;
  currentContextVersion: number;
  controlOwner: "ai" | "human" | "none";
  lastHumanMessageAt: Date | null;
  lastInboundAt: Date | null;
  /** Fim do cooldown após intervenção humana. */
  humanCooldownUntil: Date | null;
  pressureScore: number;
  maxPressure: number;
  audioContextUnknown: boolean;
  opportunityClosed: boolean;
  pendingCommitmentDueAt: Date | null;
  conflictingRun: boolean;
  requiresApproval: boolean;
  confidence: number | null;
  confidenceMin: number;
  /** Aprovação humana desta mesma versão do texto. */
  approvedAt: Date | null;
  /** Pós-cotação trata mídias novas na geração; mídia antiga não trava texto neutro. */
  postQuote: boolean;
}

export interface PreSendDecision {
  verdict: PreSendVerdict;
  reason: string;
  /** Quando adiar, novo instante mínimo. */
  deferUntil: Date | null;
}

/**
 * Última barreira antes do provider: nenhuma ação inteligente sai só porque
 * chegou o horário. Ordem = prioridade (intervenção humana vence tudo).
 */
export function evaluatePreSend(snapshot: PreSendSnapshot): PreSendDecision {
  const deny = (verdict: PreSendVerdict, reason: string, deferUntil: Date | null = null) => ({
    verdict,
    reason,
    deferUntil,
  });

  if (snapshot.opportunityClosed) {
    return deny("cancel", "A oportunidade foi encerrada antes do envio.");
  }

  if (snapshot.conflictingRun) {
    return deny("cancel", "Existe outro acompanhamento ativo para esta conversa.");
  }

  const generatedAt = snapshot.generatedAt;

  if (snapshot.lastHumanMessageAt && (!generatedAt || snapshot.lastHumanMessageAt > generatedAt)) {
    return deny("cancel", "Você enviou uma mensagem manual depois que esta ação foi preparada.");
  }

  if (snapshot.controlOwner === "human") {
    return deny("cancel", "A conversa está sendo conduzida por você agora.");
  }

  if (snapshot.humanCooldownUntil && snapshot.now < snapshot.humanCooldownUntil) {
    return deny(
      "defer",
      "Intervalo de segurança após intervenção humana ainda em curso.",
      snapshot.humanCooldownUntil,
    );
  }

  if (snapshot.lastInboundAt && (!generatedAt || snapshot.lastInboundAt > generatedAt)) {
    return deny("cancel", "O cliente respondeu depois que esta ação foi preparada.");
  }

  if (
    snapshot.actionContextVersion !== null &&
    snapshot.actionContextVersion !== snapshot.currentContextVersion
  ) {
    return deny("stale", "O contexto da conversa mudou depois da geração desta mensagem.");
  }

  const approvedCurrentVersion =
    snapshot.approvedAt !== null && (!generatedAt || snapshot.approvedAt >= generatedAt);

  if (snapshot.audioContextUnknown && !snapshot.postQuote && !approvedCurrentVersion) {
    return deny("approval", "Existe um áudio sem transcrição: revise antes de enviar.");
  }

  if (snapshot.pendingCommitmentDueAt && snapshot.now < snapshot.pendingCommitmentDueAt) {
    return deny(
      "defer",
      "Existe um compromisso pendente com prazo futuro.",
      snapshot.pendingCommitmentDueAt,
    );
  }

  if (snapshot.pressureScore > snapshot.maxPressure) {
    return deny(
      "defer",
      `Pressão acumulada (${snapshot.pressureScore}) acima do limite do fluxo (${snapshot.maxPressure}).`,
      new Date(snapshot.now.getTime() + 2 * DAY_MS),
    );
  }

  if (
    !snapshot.postQuote &&
    !approvedCurrentVersion &&
    snapshot.confidence !== null &&
    snapshot.confidence < snapshot.confidenceMin
  ) {
    return deny(
      "approval",
      `Confiança da decisão (${Math.round(snapshot.confidence * 100)}%) abaixo do mínimo do fluxo.`,
    );
  }

  if (snapshot.requiresApproval) {
    return deny("approval", "Este fluxo exige aprovação humana antes do envio.");
  }

  return {
    verdict: "send",
    reason: "Contexto conferido imediatamente antes do envio.",
    deferUntil: null,
  };
}

/** Intervalo de silêncio após uma mensagem manual do consultor. */
export const HUMAN_INTERVENTION_COOLDOWN_HOURS = 24;

export function humanCooldownUntil(
  lastHumanMessageAt: Date,
  hours = HUMAN_INTERVENTION_COOLDOWN_HOURS,
): Date {
  return new Date(lastHumanMessageAt.getTime() + hours * HOUR_MS);
}

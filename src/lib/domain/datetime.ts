import { formatDistanceToNow, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";

/**
 * Toda conversão de data/hora da aplicação passa por aqui.
 * Timestamps são persistidos em UTC (timestamptz) e exibidos sempre no horário
 * de São Paulo, o fuso da operação: a mesma data aparece igual em todas as
 * telas, em qualquer aparelho.
 */
export const DISPLAY_TIMEZONE = "America/Sao_Paulo";

const partsFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: DISPLAY_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function wallClock(date: Date) {
  const parts: Record<string, string> = {};
  for (const part of partsFormat.formatToParts(date)) parts[part.type] = part.value;
  return {
    year: parts["year"] ?? "0000",
    month: parts["month"] ?? "01",
    day: parts["day"] ?? "01",
    hour: parts["hour"] ?? "00",
    minute: parts["minute"] ?? "00",
  };
}

export function parseTimestamp(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = parseISO(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDateTime(value: string | null | undefined): string {
  const date = parseTimestamp(value);
  if (!date) return "—";
  const w = wallClock(date);
  return `${w.day}/${w.month}/${w.year} às ${w.hour}:${w.minute}`;
}

export function formatDate(value: string | null | undefined): string {
  const date = parseTimestamp(value);
  if (!date) return "—";
  const w = wallClock(date);
  return `${w.day}/${w.month}/${w.year}`;
}

export function formatRelative(value: string | null | undefined): string {
  const date = parseTimestamp(value);
  if (!date) return "—";
  return formatDistanceToNow(date, { locale: ptBR, addSuffix: true });
}

export function isToday(value: string | null | undefined): boolean {
  const date = parseTimestamp(value);
  if (!date) return false;
  const a = wallClock(date);
  const b = wallClock(new Date());
  return a.year === b.year && a.month === b.month && a.day === b.day;
}

/** Converte um timestamp ISO para o valor aceito por <input type="datetime-local">. */
export function toDateTimeInputValue(value: string | null | undefined): string {
  const date = parseTimestamp(value);
  if (!date) return "";
  const w = wallClock(date);
  return `${w.year}-${w.month}-${w.day}T${w.hour}:${w.minute}`;
}

/** Converte o valor de <input type="datetime-local"> (horário de São Paulo) para ISO (UTC). */
export function fromDateTimeInputValue(value: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!match) return null;
  const [, y, mo, d, h, mi] = match.map(Number);
  const asUtc = Date.UTC(y ?? 0, (mo ?? 1) - 1, d ?? 1, h ?? 0, mi ?? 0);
  // Diferença entre o relógio de São Paulo e o UTC naquele instante.
  const offsetAt = (instant: number) => {
    const w = wallClock(new Date(instant));
    return (
      Date.UTC(+w.year, +w.month - 1, +w.day, +w.hour, +w.minute) -
      Math.floor(instant / 60000) * 60000
    );
  };
  let instant = asUtc - offsetAt(asUtc);
  instant = asUtc - offsetAt(instant);
  return Number.isNaN(instant) ? null : new Date(instant).toISOString();
}

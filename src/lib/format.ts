/** Formatação pt-BR compartilhada pela interface. */
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export const formatMoney = (cents: number) => brl.format(cents / 100);

/** "2027-02-27" → Date em UTC ao meio-dia (evita virar o dia por fuso). */
const parseDay = (isoDay: string) => new Date(`${isoDay}T12:00:00Z`);

export const formatWeekday = (isoDay: string) =>
  parseDay(isoDay).toLocaleDateString("pt-BR", { weekday: "long", timeZone: "UTC" });

export const formatDayMonth = (isoDay: string) =>
  parseDay(isoDay).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "UTC" });

export const formatLongDate = (isoDay: string) =>
  parseDay(isoDay).toLocaleDateString("pt-BR", { day: "numeric", month: "long", timeZone: "UTC" });

export const formatDateTime = (date: Date | null) =>
  date ? date.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }) : "—";

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export const CATEGORY_STATUS_LABEL = {
  upcoming: "Em breve",
  in_progress: "Em andamento",
  finished: "Finalizada",
} as const;

export const REGISTRATION_STATUS_LABEL = {
  pending: "Aguardando pagamento",
  awaiting: "Pago · em confirmação",
  paid: "Pago · confirmado",
  cancelled: "Cancelada",
  refunded: "Reembolsado / estornado",
} as const;

/** "27 e 28 de fevereiro" (ou "30 de janeiro a 1 de fevereiro"). */
export function formatDateRange(startIso: string, endIso: string): string {
  if (startIso === endIso) return formatLongDate(startIso);
  const start = parseDay(startIso);
  const end = parseDay(endIso);
  if (start.getUTCMonth() === end.getUTCMonth()) {
    return `${start.getUTCDate()} e ${formatLongDate(endIso)}`;
  }
  return `${formatLongDate(startIso)} a ${formatLongDate(endIso)}`;
}

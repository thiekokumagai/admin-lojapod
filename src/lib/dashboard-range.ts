import type { DashboardRange } from "@/hooks/useDashboard";
import { DEFAULT_STORE_TIMEZONE, getLocalDateKey } from "@/utils/date-timezone";

export type FilterType = "today" | "7days" | "30days" | "6months" | "year" | "custom";

export const FILTER_OPTIONS: { id: Exclude<FilterType, "custom">; label: string }[] = [
  { id: "today", label: "Hoje" },
  { id: "7days", label: "7 dias" },
  { id: "30days", label: "30 dias" },
  { id: "6months", label: "6 meses" },
  { id: "year", label: "Ano" },
];

export const COMPARISON_LABEL: Record<FilterType, string> = {
  today: "vs. ontem",
  "7days": "vs. 7 dias antes",
  "30days": "vs. 30 dias antes",
  "6months": "vs. 6 meses antes",
  year: "vs. ano anterior",
  custom: "vs. período anterior",
};

// Envia a data da loja (YYYY-MM-DD). A API converte para início/fim do dia no fuso da loja.
export const toLocalDateStr = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const formatUtcDateKey = (d: Date) =>
  `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;

export function getPresetRange(
  filter: Exclude<FilterType, "custom">,
  now: Date = new Date(),
  timeZone: string = DEFAULT_STORE_TIMEZONE,
): DashboardRange {
  const endKey = getLocalDateKey(timeZone, now);
  const [y, m, d] = endKey.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, d));
  if (filter === "7days") start.setUTCDate(start.getUTCDate() - 6);
  else if (filter === "30days") start.setUTCDate(start.getUTCDate() - 29);
  else if (filter === "6months") start.setUTCMonth(start.getUTCMonth() - 6);
  else if (filter === "year") start.setUTCFullYear(start.getUTCFullYear() - 1);
  return { start: formatUtcDateKey(start), end: endKey };
}

/** "Hoje", "Últimos 7 dias", "01/11 a 14/11"… para o subtítulo da tela. */
export function describeRange(filter: FilterType, range: DashboardRange | null): string {
  const short = (iso: string) => iso.split("-").reverse().slice(0, 2).join("/");
  if (filter === "today") return "Hoje";
  if (!range) return "";
  const label =
    filter === "7days" ? "Últimos 7 dias"
    : filter === "30days" ? "Últimos 30 dias"
    : filter === "6months" ? "Últimos 6 meses"
    : filter === "year" ? "Último ano"
    : "Período personalizado";
  return `${label} · ${short(range.start)} a ${short(range.end)}`;
}

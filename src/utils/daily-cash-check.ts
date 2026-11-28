import { formatPaymentMethod } from "@/utils/payment-method";

export const CASH_LABEL = "Dinheiro";

export type CashCheckStatus = "ok" | "over" | "short" | "pending";

export interface CashCheckRow {
  label: string;
  orderCount: number;
  /** Recebido no sistema (pedidos pagos no dia). */
  system: number;
  /** O que deveria estar fisicamente: no dinheiro, soma o fundo de troco. */
  expected: number;
  counted: number | null;
  /** contado − esperado (positivo = sobrando, negativo = faltando). */
  difference: number | null;
  status: CashCheckStatus;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** "1.234,56", "1234,56" ou "1234.56" → 1234.56; vazio ou inválido → null. */
export function parseMoneyInput(value: string | undefined | null): number | null {
  if (value === undefined || value === null) return null;
  const raw = String(value).trim().replace(/\s|R\$/g, "");
  if (!raw) return null;
  const normalized = raw.includes(",") ? raw.replace(/\./g, "").replace(",", ".") : raw;
  const n = Number(normalized);
  return Number.isFinite(n) ? round2(n) : null;
}

/**
 * Máscara de dinheiro digitado em centavos, como nas outras telas do admin:
 * "5" → "0,05", "12345" → "123,45", "123456789" → "1.234.567,89". Sem dígitos → "".
 */
export function maskMoneyInput(value: string): string {
  const digits = String(value ?? "").replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 12);
  // Só zeros vira vazio: senão, apagar "0,01" com backspace travaria em "0,00"
  if (!digits || Number(digits) === 0) return "";
  return (Number(digits) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function statusFromDifference(difference: number | null): CashCheckStatus {
  if (difference === null) return "pending";
  if (Math.abs(difference) < 0.005) return "ok";
  return difference > 0 ? "over" : "short";
}

/**
 * Monta as linhas da conferência. Junta apelidos da mesma forma de pagamento ("pix", "Pix") pelo
 * nome em português, sempre mostra a linha de Dinheiro (onde fica o fundo de troco) e as linhas
 * que o usuário já contou mesmo sem venda no sistema.
 */
export function buildCashCheckRows(
  methods: Array<{ method: string; total: number; orderCount: number }>,
  counted: Record<string, string>,
  changeFund = 0,
): CashCheckRow[] {
  const byLabel = new Map<string, { system: number; orderCount: number }>();
  for (const m of methods) {
    const label = formatPaymentMethod(m.method, "Outros");
    const current = byLabel.get(label) ?? { system: 0, orderCount: 0 };
    current.system += Number(m.total) || 0;
    current.orderCount += Number(m.orderCount) || 0;
    byLabel.set(label, current);
  }
  if (!byLabel.has(CASH_LABEL)) byLabel.set(CASH_LABEL, { system: 0, orderCount: 0 });
  for (const label of Object.keys(counted)) {
    if (parseMoneyInput(counted[label]) !== null && !byLabel.has(label)) {
      byLabel.set(label, { system: 0, orderCount: 0 });
    }
  }

  return [...byLabel.entries()]
    .map(([label, { system, orderCount }]) => {
      const expected = round2(system + (label === CASH_LABEL ? changeFund : 0));
      const countedValue = parseMoneyInput(counted[label]);
      const difference = countedValue === null ? null : round2(countedValue - expected);
      return {
        label,
        orderCount,
        system: round2(system),
        expected,
        counted: countedValue,
        difference,
        status: statusFromDifference(difference),
      };
    })
    .sort((a, b) => (a.label === CASH_LABEL ? -1 : b.label === CASH_LABEL ? 1 : b.system - a.system));
}

export function summarizeCashCheck(rows: CashCheckRow[]) {
  const expected = round2(rows.reduce((acc, r) => acc + r.expected, 0));
  const checked = rows.filter((r) => r.counted !== null);
  const counted = round2(checked.reduce((acc, r) => acc + (r.counted ?? 0), 0));
  const difference = round2(checked.reduce((acc, r) => acc + (r.difference ?? 0), 0));
  return {
    expected,
    counted,
    difference,
    pending: rows.length - checked.length,
    status: checked.length === 0 ? ("pending" as const) : statusFromDifference(difference),
  };
}

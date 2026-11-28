import type { CourierDay, CourierDayOrder, SettlementMethod } from "@/services/courier-settlement.service";
import { parseMoneyInput, statusFromDifference, type CashCheckStatus } from "@/utils/daily-cash-check";

/** Formas que dá para escolher na baixa do acerto (o motoboy recebe na entrega). */
export const SETTLEMENT_METHODS: Array<{ value: SettlementMethod; label: string }> = [
  { value: "cash", label: "Dinheiro" },
  { value: "credit", label: "Cartão de crédito" },
  { value: "debit", label: "Cartão de débito" },
  { value: "pix", label: "Pix" },
  { value: "meal_voucher", label: "Vale refeição" },
  { value: "food_voucher", label: "Vale alimentação" },
];

const SETTLEMENT_METHOD_SET = new Set<string>(SETTLEMENT_METHODS.map((m) => m.value));

/** Lista de formas do acerto; com "Pix na maquininha" ligado, o Pix aparece com esse nome. */
export function settlementMethodsFor(pixOnTerminal: boolean) {
  return SETTLEMENT_METHODS.map((m) => (m.value === "pix" && pixOnTerminal ? { ...m, label: "Pix na maquininha" } : m));
}

export type SettlementRowKey = "cash" | "credit" | "debit" | "voucher" | "pix" | "online";

export interface SettlementRow {
  key: SettlementRowKey;
  label: string;
  orderCount: number;
  expected: number;
  /** Troco que entra no esperado do dinheiro (só na linha de dinheiro). */
  change: number;
  brought: number | null;
  difference: number | null;
  status: CashCheckStatus;
  /** Pix e "pago online" são só para conferir: vazios não contam na diferença. */
  optional: boolean;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

const ROW_LABEL: Record<SettlementRowKey, string> = {
  cash: "Dinheiro",
  credit: "Cartão de crédito",
  debit: "Cartão de débito",
  voucher: "Vale refeição / alimentação",
  pix: "Pix",
  online: "Pago online (cartão no site)",
};

const ROW_ORDER: SettlementRowKey[] = ["cash", "credit", "debit", "voucher", "pix", "online"];

/** Forma efetiva do pedido: a escolhida no acerto, ou a do pedido. */
export function effectiveMethod(order: CourierDayOrder, overrides: Record<string, SettlementMethod | undefined>): string | null {
  return overrides[order.id] ?? order.method;
}

/** Forma do pedido pode ser trocada no acerto? (cartão pago no site, por exemplo, não). */
export function isSettlementMethod(method: string | null): method is SettlementMethod {
  return !!method && SETTLEMENT_METHOD_SET.has(method);
}

function rowKeyFor(method: string | null): SettlementRowKey {
  switch (method) {
    case "cash":
      return "cash";
    case "credit":
      return "credit";
    case "debit":
      return "debit";
    case "meal_voucher":
    case "food_voucher":
      return "voucher";
    case "pix":
    case "pix_terminal":
      return "pix";
    default:
      return "online";
  }
}

/**
 * Rodapé do acerto: por forma, quanto o motoboy deve trazer (pedidos entregues da rota, sem os que
 * voltaram) contra o que ele trouxe. No dinheiro, se o troco saiu da gaveta, entra o troco de todos os
 * pedidos em dinheiro — inclusive os que voltaram, porque ele volta com as notas sem usar.
 * Vale só aparece se houver pedido de vale; Pix e pago online são opcionais.
 */
export function buildSettlementRows(
  courier: Pick<CourierDay, "orders" | "returnedOrders">,
  overrides: Record<string, SettlementMethod | undefined>,
  brought: Partial<Record<SettlementRowKey, string>>,
  changeFromDrawer: boolean,
  /** Loja com "Pix na maquininha": o Pix vem no comprovante da maquininha, então é conferido como cartão. */
  options: { pixOnTerminal?: boolean } = {},
): SettlementRow[] {
  const acc = new Map<SettlementRowKey, { orderCount: number; total: number; change: number }>();
  const get = (key: SettlementRowKey) => {
    const cur = acc.get(key) ?? { orderCount: 0, total: 0, change: 0 };
    acc.set(key, cur);
    return cur;
  };

  // Sempre mostra dinheiro, crédito, débito e Pix (para digitar mesmo com zero)
  (["cash", "credit", "debit", "pix"] as SettlementRowKey[]).forEach(get);

  for (const o of courier.orders) {
    const method = effectiveMethod(o, overrides);
    const row = get(rowKeyFor(method));
    row.orderCount += 1;
    row.total += o.totalOrder;
    if (method === "cash" && changeFromDrawer) get("cash").change += o.changeAmount;
  }
  if (changeFromDrawer) {
    for (const o of courier.returnedOrders) {
      if (o.method === "cash") get("cash").change += o.changeAmount;
    }
  }

  return ROW_ORDER.filter((key) => acc.has(key)).map((key) => {
    const { orderCount, total, change } = acc.get(key)!;
    const expected = round2(total + change);
    const value = parseMoneyInput(brought[key]);
    const difference = value === null ? null : round2(value - expected);
    const pixOnTerminal = key === "pix" && !!options.pixOnTerminal;
    return {
      key,
      label: pixOnTerminal ? "Pix na maquininha" : ROW_LABEL[key],
      orderCount,
      expected,
      change: round2(change),
      brought: value,
      difference,
      status: statusFromDifference(difference),
      optional: (key === "pix" && !pixOnTerminal) || key === "online",
    };
  });
}

export function summarizeSettlement(rows: SettlementRow[]) {
  const expected = round2(rows.reduce((a, r) => a + r.expected, 0));
  const brought = round2(rows.reduce((a, r) => a + (r.brought ?? 0), 0));
  const difference = round2(rows.reduce((a, r) => a + (r.difference ?? 0), 0));
  // Falta conferir: linha obrigatória com valor esperado e sem nada digitado
  const pending = rows.filter((r) => !r.optional && r.brought === null && r.expected > 0).length;
  const anyTyped = rows.some((r) => r.brought !== null);
  return {
    expected,
    brought,
    difference,
    pending,
    status: !anyTyped ? ("pending" as const) : pending > 0 ? ("pending" as const) : statusFromDifference(difference),
  };
}

/** Pedidos que ainda precisam de baixa (entregues pela rota, sem pagamento). */
export function pendingOrders(courier: Pick<CourierDay, "orders">): CourierDayOrder[] {
  return courier.orders.filter((o) => o.paymentStatus !== "PAID");
}

/** Chave compartilhada com a Conferência do Dia: o troco que o motoboy leva sai da gaveta? */
export const changeFromDrawerKey = (storeId: string) => `courier-change-from-drawer:${storeId}`;

import type { OrderLoyaltyStatus } from "@/types/order";

const formatBRL = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Number.isFinite(value) ? value : 0,
  );

interface LoyaltyPrintOrderContext {
  paymentStatus?: string | null;
  status?: string | null;
}

function formatBalanceLines(status: OrderLoyaltyStatus): string[] {
  const currentStamps = Math.max(0, Number(status.currentStamps || 0));
  const stampsRequired = Math.max(1, Number(status.stampsRequired || 10));
  const pointsBalance = Math.max(0, Math.round(Number(status.pointsBalance || 0)));
  const cashbackBalance = Math.max(0, Number(status.cashbackBalance || 0));
  const currentTierPercent = Math.max(0, Number(status.currentTierPercent || 0));

  switch (status.programType) {
    case "FREE_PRODUCT": {
      const remaining = Math.max(0, stampsRequired - currentStamps);
      const suffix = remaining === 0 ? "(Cartão completo!)" : `(faltam ${remaining})`;
      return [`Selos: ${currentStamps}/${stampsRequired} ${suffix}`];
    }
    case "POINTS_DISCOUNT":
      return [`Pontos: ${pointsBalance} pts`];
    case "CASHBACK":
      return [`Cashback: ${formatBRL(cashbackBalance)}`];
    case "PROGRESSIVE_DISCOUNT": {
      const suffix = currentTierPercent > 0 ? ` (${currentTierPercent}% desc.)` : "";
      return [`Pedidos: ${currentStamps}${suffix}`];
    }
    case "HYBRID": {
      const remaining = Math.max(0, stampsRequired - currentStamps);
      const stampSuffix = remaining === 0 ? " (Completo!)" : "";
      return [`Selos: ${currentStamps}/${stampsRequired}${stampSuffix} | Pontos: ${pointsBalance} pts`];
    }
    default:
      return [];
  }
}

/**
 * Linha "quanto este pedido rende". O saldo impresso é o de antes do crédito,
 * que só acontece quando o pedido é pago/concluído.
 */
export function formatLoyaltyPendingLine(
  status?: OrderLoyaltyStatus | null,
  order?: LoyaltyPrintOrderContext | null,
): string | null {
  if (!status || !status.programType) return null;

  const pendingStamps = Math.max(0, Number(status.pendingStamps || 0));
  const pendingPoints = Math.max(0, Math.round(Number(status.pendingPoints || 0)));
  const pendingCashback = Math.max(0, Number(status.pendingCashback || 0));
  if (pendingStamps === 0 && pendingPoints === 0 && pendingCashback === 0) return null;

  const currentStamps = Math.max(0, Number(status.currentStamps || 0));
  const stampsRequired = Math.max(1, Number(status.stampsRequired || 10));
  const pointsBalance = Math.max(0, Math.round(Number(status.pointsBalance || 0)));
  const cashbackBalance = Math.max(0, Number(status.cashbackBalance || 0));
  const isPaid = order?.paymentStatus === "PAID" || order?.status === "COMPLETED";
  const prefix = isPaid ? "Este pedido: " : "Ao pagar: ";
  const nextStamps = currentStamps + pendingStamps;

  switch (status.programType) {
    case "FREE_PRODUCT":
      if (pendingStamps === 0) return null;
      return `${prefix}+${pendingStamps} selo ${
        nextStamps >= stampsRequired ? "(Cartão completo!)" : `(fica ${nextStamps}/${stampsRequired})`
      }`;
    case "POINTS_DISCOUNT":
      if (pendingPoints === 0) return null;
      return `${prefix}+${pendingPoints} pts (fica ${pointsBalance + pendingPoints} pts)`;
    case "CASHBACK":
      if (pendingCashback === 0) return null;
      return `${prefix}+${formatBRL(pendingCashback)} (fica ${formatBRL(cashbackBalance + pendingCashback)})`;
    case "PROGRESSIVE_DISCOUNT":
      if (pendingStamps === 0) return null;
      return `${prefix}+${pendingStamps} pedido (fica ${nextStamps})`;
    case "HYBRID":
      return `${prefix}+${pendingStamps} selo | +${pendingPoints} pts`;
    default:
      return null;
  }
}

/**
 * No cupom impresso a fidelidade só aparece quando o pedido pontua: rende algo ao pagar/concluir
 * ou já rendeu (reimpressão de pedido creditado).
 */
export function orderEarnsLoyalty(
  status?: OrderLoyaltyStatus | null,
  order?: LoyaltyPrintOrderContext | null,
): boolean {
  if (!status || !status.programType) return false;
  return status.orderEarned === true || formatLoyaltyPendingLine(status, order) !== null;
}

export function formatLoyaltyStatusLines(
  status?: OrderLoyaltyStatus | null,
  order?: LoyaltyPrintOrderContext | null,
): string[] {
  if (!status || !status.programType) return [];

  const balanceLines =
    status.status === "NEW" ? ["Cliente novo no programa"] : formatBalanceLines(status);
  if (balanceLines.length === 0) return [];

  const pendingLine = formatLoyaltyPendingLine(status, order);
  return pendingLine ? [...balanceLines, pendingLine] : balanceLines;
}

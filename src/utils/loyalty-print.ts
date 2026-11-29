import type { OrderLoyaltyStatus } from "@/types/order";

const formatBRL = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Number.isFinite(value) ? value : 0,
  );

export function formatLoyaltyStatusLines(
  status?: OrderLoyaltyStatus | null,
): string[] {
  if (!status || !status.programType) return [];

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

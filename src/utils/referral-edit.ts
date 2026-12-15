/**
 * Indique e Ganhe na edição do pedido: o desconto e o crédito usados na compra continuam (mesmo valor
 * em R$, sem novo uso nem estorno). Nunca passam do valor dos produtos, então o total não fica negativo.
 */
export function referralAppliedOnEdit(
  order: { referralDiscount?: number | null; referralCreditUsed?: number | null } | null | undefined,
  productsTotal: number,
): number {
  const saved = (Number(order?.referralDiscount) || 0) + (Number(order?.referralCreditUsed) || 0);
  return Math.round(Math.min(saved, Math.max(0, productsTotal)) * 100) / 100;
}

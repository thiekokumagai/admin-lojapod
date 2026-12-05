/**
 * Controle de estoque: padrão da loja (Configurações) + exceção por produto.
 * Espelha a regra da API (products/domain/utils/stock-tracking.ts).
 */
export type StockTrackingMode = "inherit" | "track" | "untracked";

/** null = segue a loja; true = controla; false = não controla. */
export function modeFromTrackStock(trackStock: boolean | null | undefined): StockTrackingMode {
  if (trackStock === true) return "track";
  if (trackStock === false) return "untracked";
  return "inherit";
}

export function trackStockFromMode(mode: StockTrackingMode): boolean | null {
  if (mode === "track") return true;
  if (mode === "untracked") return false;
  return null;
}

/** Controle efetivo. Vendido por peso nunca controla em unidades. */
export function resolveStockTracked(
  trackStock: boolean | null | undefined,
  storeDefault: boolean | null | undefined,
  isSoldByWeight = false,
): boolean {
  if (isSoldByWeight) return false;
  if (trackStock === true || trackStock === false) return trackStock;
  return storeDefault !== false;
}

/**
 * Limite de quantidade numa venda do painel: o saldo quando o produto controla estoque;
 * sem limite (undefined) quando não controla.
 */
export function saleStockLimit(
  product: { stockTracked?: boolean } | null | undefined,
  stock: number,
): number | undefined {
  return product?.stockTracked === false ? undefined : stock;
}

/** Produto que pode ser vendido no balcão: sem controle sempre; com controle, só com saldo. */
export function isSellable(product: {
  status?: string;
  isSoldByWeight?: boolean;
  stockTracked?: boolean;
  totalStock: number;
}): boolean {
  return Boolean(product.isSoldByWeight) || product.stockTracked === false || product.totalStock > 0;
}

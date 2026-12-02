import type { Combo, ComboItemResponse } from "@/services/combo.service";
import type { ProductItem } from "@/types/product";

/** Variação escolhida para um item do combo, no formato que a API espera em `comboSelections`. */
export interface ComboSelection {
  productId: string;
  productItemId: string;
  variation: string;
  productName: string;
}

/** Itens do combo sem variação fixa (um por produto): a API pede a escolha quando o produto tem variações. */
export function comboItemsWithoutFixedVariation(combo: Pick<Combo, "items">): ComboItemResponse[] {
  const seen = new Set<string>();
  return (combo.items || []).filter((ci) => {
    if (ci.productItemId || ci.variation || seen.has(ci.productId)) return false;
    seen.add(ci.productId);
    return true;
  });
}

export function productItemLabel(item: Pick<ProductItem, "options">): string {
  return (item.options || []).map((o) => o.optionValue).join(" - ");
}

/** Opções escolhíveis de um produto (itens com variação). Vazio = produto simples, não pede escolha. */
export function variationItems(items?: ProductItem[] | null): ProductItem[] {
  return (items || []).filter((i) => (i.options || []).length > 0);
}

/** Texto da linha do combo no pedido manual; também separa linhas do mesmo combo com escolhas diferentes. */
export function comboSelectionLabel(selections: ComboSelection[]): string {
  return selections.map((s) => `${s.productName}: ${s.variation}`).join(" | ");
}

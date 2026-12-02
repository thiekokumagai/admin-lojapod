import { describe, expect, it } from "vitest";
import type { ComboItemResponse } from "@/services/combo.service";
import {
  comboItemsWithoutFixedVariation,
  comboSelectionLabel,
  productItemLabel,
  variationItems,
} from "./combo-variation";

const ci = (productId: string, extra: Record<string, unknown> = {}) =>
  ({ id: productId, comboId: "c1", productId, productName: productId, productPrice: 0, currentStock: 1, quantity: 1, ...extra }) as ComboItemResponse;

describe("variação do combo no pedido manual", () => {
  it("só pede escolha nos itens sem variação fixa, uma vez por produto", () => {
    const items = [ci("fixo", { productItemId: "i1", variation: "P" }), ci("livre"), ci("livre"), ci("rotulo", { variation: "M" })];
    expect(comboItemsWithoutFixedVariation({ items }).map((i) => i.productId)).toEqual(["livre"]);
  });

  it("produto sem opções não pede escolha; opções viram 'A - B'", () => {
    const items = [
      { id: "s", stock: 5, options: [] },
      { id: "v", stock: 2, options: [{ variationId: "x", optionId: "o1", optionValue: "P" }, { variationId: "y", optionId: "o2", optionValue: "Azul" }] },
    ];
    expect(variationItems(items).map((i) => i.id)).toEqual(["v"]);
    expect(productItemLabel(items[1])).toBe("P - Azul");
    expect(variationItems(undefined)).toEqual([]);
  });

  it("rótulo da linha lista produto e variação", () => {
    expect(
      comboSelectionLabel([
        { productId: "a", productItemId: "1", variation: "P - Azul", productName: "Camiseta" },
        { productId: "b", productItemId: "2", variation: "Menta", productName: "Essência" },
      ]),
    ).toBe("Camiseta: P - Azul | Essência: Menta");
  });
});

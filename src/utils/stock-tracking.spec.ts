import { describe, expect, it } from "vitest";
import {
  isSellable,
  modeFromTrackStock,
  resolveStockTracked,
  saleStockLimit,
  trackStockFromMode,
} from "./stock-tracking";

describe("stock-tracking (painel)", () => {
  it("converte entre o valor da API e a opção do formulário", () => {
    expect(modeFromTrackStock(null)).toBe("inherit");
    expect(modeFromTrackStock(undefined)).toBe("inherit");
    expect(modeFromTrackStock(true)).toBe("track");
    expect(modeFromTrackStock(false)).toBe("untracked");
    expect(trackStockFromMode("inherit")).toBeNull();
    expect(trackStockFromMode("track")).toBe(true);
    expect(trackStockFromMode("untracked")).toBe(false);
  });

  it("resolve o controle efetivo como a API", () => {
    expect(resolveStockTracked(null, false)).toBe(false);
    expect(resolveStockTracked(null, undefined)).toBe(true);
    expect(resolveStockTracked(true, false)).toBe(true);
    expect(resolveStockTracked(false, true)).toBe(false);
    expect(resolveStockTracked(true, true, true)).toBe(false);
  });

  it("limite de venda: saldo com controle; sem limite sem controle", () => {
    expect(saleStockLimit({ stockTracked: true }, 3)).toBe(3);
    expect(saleStockLimit({}, 3)).toBe(3);
    expect(saleStockLimit({ stockTracked: false }, 0)).toBeUndefined();
  });

  it("vendável no balcão", () => {
    expect(isSellable({ totalStock: 0, stockTracked: false })).toBe(true);
    expect(isSellable({ totalStock: 0, isSoldByWeight: true })).toBe(true);
    expect(isSellable({ totalStock: 0, stockTracked: true })).toBe(false);
    expect(isSellable({ totalStock: 2 })).toBe(true);
  });
});

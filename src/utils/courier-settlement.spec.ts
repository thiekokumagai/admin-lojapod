import { describe, expect, it } from "vitest";
import type { CourierDayOrder } from "@/services/courier-settlement.service";
import { buildSettlementRows, pendingOrders, settlementMethodsFor, summarizeSettlement } from "./courier-settlement";

const order = (n: number, method: string, totalOrder: number, extra: Partial<CourierDayOrder> = {}): CourierDayOrder => ({
  id: `o${n}`,
  orderNumber: n,
  customerName: `C${n}`,
  neighborhood: null,
  paymentMethod: method,
  method,
  status: "COMPLETED",
  paymentStatus: "PENDING",
  totalOrder,
  changeAmount: 0,
  amountProvided: null,
  isCash: method === "cash",
  ...extra,
});

const courier = {
  orders: [
    order(1, "credit", 50),
    order(2, "credit", 35),
    order(3, "debit", 42),
    order(4, "cash", 80, { changeAmount: 20 }),
    order(5, "pix", 40, { paymentStatus: "PAID" }),
  ],
  returnedOrders: [order(9, "cash", 60, { changeAmount: 30, status: "CONFIRMED" })],
};

const row = (rows: ReturnType<typeof buildSettlementRows>, key: string) => rows.find((r) => r.key === key)!;

describe("courier-settlement", () => {
  it("separa o esperado por forma: crédito e débito à parte, dinheiro com o troco (inclusive o dos que voltaram)", () => {
    const rows = buildSettlementRows(courier, {}, {}, true);
    expect(rows.map((r) => r.key)).toEqual(["cash", "credit", "debit", "pix"]); // sem vale: nenhum pedido de vale
    expect(row(rows, "credit")).toMatchObject({ orderCount: 2, expected: 85 });
    expect(row(rows, "debit")).toMatchObject({ orderCount: 1, expected: 42 });
    expect(row(rows, "cash")).toMatchObject({ orderCount: 1, change: 50, expected: 130 });
    expect(row(rows, "pix")).toMatchObject({ expected: 40, optional: true });
  });

  it("sem troco da gaveta, o dinheiro é só o valor dos pedidos", () => {
    expect(row(buildSettlementRows(courier, {}, {}, false), "cash")).toMatchObject({ change: 0, expected: 80 });
  });

  it("digitando o que bateu, tudo confere; Pix vazio não muda a diferença", () => {
    const rows = buildSettlementRows(courier, {}, { cash: "130,00", credit: "85,00", debit: "42,00" }, true);
    expect(rows.filter((r) => !r.optional).every((r) => r.status === "ok")).toBe(true);
    expect(summarizeSettlement(rows)).toMatchObject({ difference: 0, pending: 0, status: "ok" });
  });

  it("trocar um pedido do crédito para o débito muda os esperados na hora", () => {
    const rows = buildSettlementRows(courier, { o2: "debit" }, {}, true);
    expect(row(rows, "credit")).toMatchObject({ orderCount: 1, expected: 50 });
    expect(row(rows, "debit")).toMatchObject({ orderCount: 2, expected: 77 });
  });

  it("vale aparece só quando existe pedido de vale; cartão pago no site fica como opcional", () => {
    const rows = buildSettlementRows(
      { orders: [order(1, "meal_voucher", 30), order(2, "credit_online", 70, { paymentStatus: "PAID" })], returnedOrders: [] },
      {},
      {},
      true,
    );
    expect(row(rows, "voucher")).toMatchObject({ expected: 30, optional: false });
    expect(row(rows, "online")).toMatchObject({ expected: 70, optional: true });
  });

  it("faltando dinheiro aparece no total e a linha sem valor deixa como a conferir", () => {
    const rows = buildSettlementRows(courier, {}, { cash: "120,00", credit: "85,00" }, true);
    expect(row(rows, "cash")).toMatchObject({ difference: -10, status: "short" });
    expect(summarizeSettlement(rows)).toMatchObject({ pending: 1, status: "pending", difference: -10 });
  });

  it("com Pix na maquininha, a linha do Pix muda de nome e passa a contar como a do cartão", () => {
    const rows = buildSettlementRows(courier, {}, {}, true, { pixOnTerminal: true });
    expect(row(rows, "pix")).toMatchObject({ label: "Pix na maquininha", optional: false, expected: 40 });
    // Sem valor digitado no Pix na maquininha, o acerto fica a conferir
    const filled = buildSettlementRows(courier, {}, { cash: "130,00", credit: "85,00", debit: "42,00" }, true, { pixOnTerminal: true });
    expect(summarizeSettlement(filled)).toMatchObject({ pending: 1, status: "pending" });
  });

  it("lista de formas usa o nome Pix na maquininha quando ligado", () => {
    expect(settlementMethodsFor(true).find((m) => m.value === "pix")?.label).toBe("Pix na maquininha");
    expect(settlementMethodsFor(false).find((m) => m.value === "pix")?.label).toBe("Pix");
  });

  it("pedidos pendentes são os sem baixa", () => {
    expect(pendingOrders(courier).map((o) => o.orderNumber)).toEqual([1, 2, 3, 4]);
  });
});


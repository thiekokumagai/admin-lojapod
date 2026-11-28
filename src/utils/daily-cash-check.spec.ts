import { describe, expect, it } from "vitest";
import { buildCashCheckRows, maskMoneyInput, parseMoneyInput, summarizeCashCheck } from "./daily-cash-check";

describe("daily-cash-check", () => {
  it("lê valores em reais digitados de vários jeitos", () => {
    expect(parseMoneyInput("1.234,56")).toBe(1234.56);
    expect(parseMoneyInput("R$ 50,1")).toBe(50.1);
    expect(parseMoneyInput("80.5")).toBe(80.5);
    expect(parseMoneyInput("")).toBeNull();
    expect(parseMoneyInput("abc")).toBeNull();
  });

  it("máscara de dinheiro formata em centavos enquanto digita", () => {
    expect(maskMoneyInput("5")).toBe("0,05");
    expect(maskMoneyInput("12345")).toBe("123,45");
    expect(maskMoneyInput("123456789")).toBe("1.234.567,89");
    expect(maskMoneyInput("R$ 1.234,5")).toBe("123,45");
    expect(maskMoneyInput("0,0")).toBe("");
    expect(maskMoneyInput("abc")).toBe("");
    expect(parseMoneyInput(maskMoneyInput("123456"))).toBe(1234.56);
  });

  it("junta apelidos da mesma forma e soma o fundo de troco só no dinheiro", () => {
    const rows = buildCashCheckRows(
      [
        { method: "pix", total: 100, orderCount: 2 },
        { method: "Pix", total: 50, orderCount: 1 },
        { method: "Dinheiro", total: 70, orderCount: 3 },
      ],
      { Dinheiro: "120,00", Pix: "150" },
      50,
    );

    const cash = rows.find((r) => r.label === "Dinheiro")!;
    expect(rows[0].label).toBe("Dinheiro");
    expect(cash.expected).toBe(120);
    expect(cash.status).toBe("ok");

    const pix = rows.find((r) => r.label === "Pix")!;
    expect(pix).toMatchObject({ system: 150, orderCount: 3, expected: 150, difference: 0, status: "ok" });
  });

  it("aponta falta e sobra, e deixa como a conferir o que não foi contado", () => {
    const rows = buildCashCheckRows(
      [
        { method: "Dinheiro", total: 100, orderCount: 1 },
        { method: "credit", total: 200, orderCount: 1 },
        { method: "debit", total: 30, orderCount: 1 },
      ],
      { Dinheiro: "90", "Cartão de Crédito": "205" },
    );

    expect(rows.find((r) => r.label === "Dinheiro")).toMatchObject({ difference: -10, status: "short" });
    expect(rows.find((r) => r.label === "Cartão de Crédito")).toMatchObject({ difference: 5, status: "over" });
    expect(rows.find((r) => r.label === "Cartão de Débito")).toMatchObject({ counted: null, status: "pending" });

    const summary = summarizeCashCheck(rows);
    expect(summary).toMatchObject({ expected: 330, counted: 295, difference: -5, pending: 1, status: "short" });
  });

  it("mostra Dinheiro mesmo sem venda em dinheiro no dia", () => {
    const rows = buildCashCheckRows([{ method: "Pix", total: 10, orderCount: 1 }], {});
    expect(rows.map((r) => r.label)).toEqual(["Dinheiro", "Pix"]);
    expect(summarizeCashCheck(rows).status).toBe("pending");
  });
});

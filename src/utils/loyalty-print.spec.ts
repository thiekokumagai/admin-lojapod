import { describe, expect, it } from "vitest";
import { formatLoyaltyStatusLines, orderEarnsLoyalty } from "./loyalty-print";

describe("formatLoyaltyStatusLines", () => {
  it("retorna vazio quando não há loyaltyStatus", () => {
    expect(formatLoyaltyStatusLines(null)).toEqual([]);
    expect(formatLoyaltyStatusLines(undefined)).toEqual([]);
  });

  it("formata todos os 5 tipos de programa de fidelidade", () => {
    expect(
      formatLoyaltyStatusLines({
        programType: "FREE_PRODUCT",
        rewardText: "Pod Grátis",
        currentStamps: 3,
        stampsRequired: 10,
        pointsBalance: 0,
        cashbackBalance: 0,
        totalCompleted: 0,
        currentTierPercent: 0,
        status: "ACTIVE",
      }),
    ).toEqual(["Selos: 3/10 (faltam 7)"]);

    expect(
      formatLoyaltyStatusLines({
        programType: "FREE_PRODUCT",
        rewardText: "Pod Grátis",
        currentStamps: 10,
        stampsRequired: 10,
        pointsBalance: 0,
        cashbackBalance: 0,
        totalCompleted: 1,
        currentTierPercent: 0,
        status: "COMPLETED",
      }),
    ).toEqual(["Selos: 10/10 (Cartão completo!)"]);

    expect(
      formatLoyaltyStatusLines({
        programType: "POINTS_DISCOUNT",
        rewardText: "Desconto",
        currentStamps: 0,
        stampsRequired: 10,
        pointsBalance: 450,
        cashbackBalance: 0,
        totalCompleted: 0,
        currentTierPercent: 0,
        status: "ACTIVE",
      }),
    ).toEqual(["Pontos: 450 pts"]);

    const cb = formatLoyaltyStatusLines({
      programType: "CASHBACK",
      rewardText: "Cashback",
      currentStamps: 0,
      stampsRequired: 10,
      pointsBalance: 0,
      cashbackBalance: 22.5,
      totalCompleted: 0,
      currentTierPercent: 0,
      status: "ACTIVE",
    });
    expect(cb[0]).toContain("Cashback:");
    expect(cb[0]).toContain("22,50");

    expect(
      formatLoyaltyStatusLines({
        programType: "PROGRESSIVE_DISCOUNT",
        rewardText: "Progressivo",
        currentStamps: 5,
        stampsRequired: 10,
        pointsBalance: 0,
        cashbackBalance: 0,
        totalCompleted: 0,
        currentTierPercent: 5,
        status: "ACTIVE",
      }),
    ).toEqual(["Pedidos: 5 (5% desc.)"]);

    expect(
      formatLoyaltyStatusLines({
        programType: "HYBRID",
        rewardText: "Híbrido",
        currentStamps: 6,
        stampsRequired: 10,
        pointsBalance: 180,
        cashbackBalance: 0,
        totalCompleted: 0,
        currentTierPercent: 0,
        status: "ACTIVE",
      }),
    ).toEqual(["Selos: 6/10 | Pontos: 180 pts"]);
  });

  const base = {
    rewardText: "Programa",
    currentStamps: 0,
    stampsRequired: 10,
    pointsBalance: 0,
    cashbackBalance: 0,
    totalCompleted: 0,
    currentTierPercent: 0,
    status: "ACTIVE",
  };

  it("mostra quanto o pedido vai render quando ainda não foi creditado", () => {
    expect(
      formatLoyaltyStatusLines({ ...base, programType: "FREE_PRODUCT", currentStamps: 3, pendingStamps: 1 }),
    ).toEqual(["Selos: 3/10 (faltam 7)", "Ao pagar: +1 selo (fica 4/10)"]);

    expect(
      formatLoyaltyStatusLines({ ...base, programType: "FREE_PRODUCT", currentStamps: 9, pendingStamps: 1 }),
    ).toEqual(["Selos: 9/10 (faltam 1)", "Ao pagar: +1 selo (Cartão completo!)"]);

    expect(
      formatLoyaltyStatusLines({ ...base, programType: "POINTS_DISCOUNT", pointsBalance: 120, pendingStamps: 1, pendingPoints: 35 }),
    ).toEqual(["Pontos: 120 pts", "Ao pagar: +35 pts (fica 155 pts)"]);

    const cb = formatLoyaltyStatusLines({
      ...base,
      programType: "CASHBACK",
      cashbackBalance: 10,
      pendingStamps: 1,
      pendingCashback: 2.5,
    });
    expect(cb[1]).toMatch(/^Ao pagar: \+R\$\s2,50 \(fica R\$\s12,50\)$/);

    expect(
      formatLoyaltyStatusLines({ ...base, programType: "PROGRESSIVE_DISCOUNT", currentStamps: 4, pendingStamps: 1 }),
    ).toEqual(["Pedidos: 4", "Ao pagar: +1 pedido (fica 5)"]);

    expect(
      formatLoyaltyStatusLines({ ...base, programType: "HYBRID", currentStamps: 2, pointsBalance: 50, pendingStamps: 1, pendingPoints: 40 }),
    ).toEqual(["Selos: 2/10 | Pontos: 50 pts", "Ao pagar: +1 selo | +40 pts"]);
  });

  it("cliente novo não mostra saldo 0", () => {
    expect(
      formatLoyaltyStatusLines({ ...base, programType: "POINTS_DISCOUNT", status: "NEW", pendingStamps: 1, pendingPoints: 35 }),
    ).toEqual(["Cliente novo no programa", "Ao pagar: +35 pts (fica 35 pts)"]);
  });

  it("pedido pago usa 'Este pedido' e pendente zero não gera linha extra", () => {
    expect(
      formatLoyaltyStatusLines(
        { ...base, programType: "POINTS_DISCOUNT", pointsBalance: 10, pendingStamps: 1, pendingPoints: 5 },
        { paymentStatus: "PAID" },
      ),
    ).toEqual(["Pontos: 10 pts", "Este pedido: +5 pts (fica 15 pts)"]);

    expect(
      formatLoyaltyStatusLines({ ...base, programType: "POINTS_DISCOUNT", pointsBalance: 155 }),
    ).toEqual(["Pontos: 155 pts"]);
  });
});

describe("orderEarnsLoyalty (cupom só mostra fidelidade quando o pedido pontua)", () => {
  const status = {
    programType: "FREE_PRODUCT",
    rewardText: "1 Pod",
    currentStamps: 3,
    stampsRequired: 10,
    pointsBalance: 0,
    cashbackBalance: 0,
    totalCompleted: 0,
    currentTierPercent: 0,
    status: "ACTIVE",
  };

  it("vai pontuar ao pagar ou já pontuou: mostra", () => {
    expect(orderEarnsLoyalty({ ...status, pendingStamps: 1 })).toBe(true);
    expect(orderEarnsLoyalty({ ...status, pendingStamps: 0, orderEarned: true })).toBe(true);
  });

  it("não pontua (abaixo do mínimo, brinde, cancelado) ou sem programa: não mostra", () => {
    expect(orderEarnsLoyalty({ ...status, pendingStamps: 0, orderEarned: false })).toBe(false);
    expect(orderEarnsLoyalty({ ...status, status: "NEW", pendingStamps: 0 })).toBe(false);
    expect(orderEarnsLoyalty(null)).toBe(false);
  });
});

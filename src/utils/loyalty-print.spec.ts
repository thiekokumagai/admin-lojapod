import { describe, expect, it } from "vitest";
import { formatLoyaltyStatusLines } from "./loyalty-print";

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
});

import { describe, expect, it } from "vitest";
import { referralAppliedOnEdit } from "./referral-edit";

describe("referralAppliedOnEdit — Indique e Ganhe ao editar pedido", () => {
  it("mantém desconto + crédito gravados no pedido", () => {
    expect(referralAppliedOnEdit({ referralDiscount: 10, referralCreditUsed: 5 }, 120)).toBe(15);
  });

  it("pedido sem indicação: nada muda", () => {
    expect(referralAppliedOnEdit({}, 120)).toBe(0);
    expect(referralAppliedOnEdit(undefined, 120)).toBe(0);
  });

  it("produtos abaixo do desconto: usa só até o valor dos produtos (total nunca negativo)", () => {
    expect(referralAppliedOnEdit({ referralDiscount: 10, referralCreditUsed: 5 }, 6)).toBe(6);
    expect(referralAppliedOnEdit({ referralDiscount: 10 }, -3)).toBe(0);
  });
});

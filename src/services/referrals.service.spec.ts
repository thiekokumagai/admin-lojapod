import { describe, expect, it } from "vitest";
import {
  formatCurrencyFromNumber,
  formatPercentFromNumber,
  maskCurrencyInput,
  maskIntegerInput,
  maskPercentInput,
  parseDecimalInput,
  parseIntegerInput,
} from "./referrals.service";

describe("referrals.service masks and parsers", () => {
  it("masks currency inputs in BRL cents and allows clearing to empty", () => {
    expect(maskCurrencyInput("")).toBe("");
    expect(maskCurrencyInput("5")).toBe("0,05");
    expect(maskCurrencyInput("1550")).toBe("15,50");
    expect(maskCurrencyInput("R$ 1.234,56")).toBe("1.234,56");
    expect(maskCurrencyInput("abc")).toBe("");
  });

  it("masks percent inputs (0-100, up to 2 decimals) and allows clearing to empty", () => {
    expect(maskPercentInput("")).toBe("");
    expect(maskPercentInput("10")).toBe("10");
    expect(maskPercentInput("12.5")).toBe("12,5");
    expect(maskPercentInput("12,567")).toBe("12,56");
    expect(maskPercentInput("150")).toBe("100");
    expect(maskPercentInput("abc")).toBe("");
  });

  it("masks integer inputs keeping only digits and allows clearing to empty", () => {
    expect(maskIntegerInput("")).toBe("");
    expect(maskIntegerInput("10a")).toBe("10");
    expect(maskIntegerInput("0")).toBe("0");
  });

  it("round-trips API numbers <-> masked strings accurately (including >= 1.000,00)", () => {
    const formatted = formatCurrencyFromNumber(1234.56);
    expect(formatted).toBe("1.234,56");
    expect(parseDecimalInput(formatted)).toBe(1234.56);

    const pct = formatPercentFromNumber(12.5);
    expect(pct).toBe("12,5");
    expect(parseDecimalInput(pct)).toBe(12.5);

    expect(parseDecimalInput("R$ 20,00")).toBe(20);
    expect(parseDecimalInput("")).toBe(0);
    expect(parseIntegerInput("15")).toBe(15);
    expect(parseIntegerInput("")).toBe(0);
  });
});

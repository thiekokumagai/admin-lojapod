import { describe, expect, it } from "vitest";
import {
  DEFAULT_DELIVERY_ESTIMATE,
  formatDeliveryEstimate,
  getDeliveryEstimateError,
  normalizeDeliveryEstimate,
} from "./delivery-estimate";

describe("delivery-estimate (admin)", () => {
  it("formata igual ao site", () => {
    expect(formatDeliveryEstimate(DEFAULT_DELIVERY_ESTIMATE, 12)).toBe("30 a 40 minutos");
    expect(formatDeliveryEstimate({ mode: "ADD", min: 20, max: 30 }, 12)).toBe("35 a 45 minutos");
    expect(formatDeliveryEstimate({ mode: "FIXED", min: null, max: 60 }, 12)).toBe("até 60 minutos");
    expect(formatDeliveryEstimate({ mode: "FIXED", min: 50, max: 60 })).toBe("50 a 60 minutos");
    expect(normalizeDeliveryEstimate({ mode: "FIXED", max: 999 })).toEqual(DEFAULT_DELIVERY_ESTIMATE);
  });

  it.each([
    ["ADD", "", "25", "Informe quantos minutos somar no mínimo."],
    ["FIXED", "", "", "Informe o prazo máximo em minutos."],
    ["FIXED", "", "241", "Use minutos inteiros entre 0 e 240."],
    ["FIXED", "", "0", "O prazo fixo precisa ser maior que zero."],
    ["ADD", "30", "20", "O segundo valor precisa ser maior ou igual ao primeiro."],
  ] as const)("%s %s/%s → erro", (mode, min, max, message) => {
    expect(getDeliveryEstimateError(mode, min, max)).toBe(message);
  });

  it.each([
    ["ADD", "0", "0"],
    ["ADD", "15", "25"],
    ["FIXED", "", "60"],
    ["FIXED", "50", "60"],
  ] as const)("%s %s/%s é válido e o site aceita igual", (mode, min, max) => {
    expect(getDeliveryEstimateError(mode, min, max)).toBeNull();
    const raw = { mode, min: min === "" ? null : Number(min), max: Number(max) };
    expect(normalizeDeliveryEstimate(raw)).toEqual(raw);
  });
});

describe("modo Tempo do Google Maps (admin)", () => {
  it("não tem campos para validar e formata igual ao site", () => {
    expect(getDeliveryEstimateError("GOOGLE", "", "")).toBeNull();
    expect(formatDeliveryEstimate(normalizeDeliveryEstimate({ mode: "GOOGLE" }), 12)).toBe("12 minutos");
  });
});

import { describe, expect, it } from "vitest";
import { formatPhone, normalizePhoneDigits } from "./formatters";

describe("telefone no admin: aceita o que vier colado", () => {
  it.each([
    ["+55 11 98765-4321", "(11) 98765-4321"],
    ["5511987654321", "(11) 98765-4321"],
    ["011 98765-4321", "(11) 98765-4321"],
    ["11987654321", "(11) 98765-4321"],
    ["(11) 98765-4321", "(11) 98765-4321"],
    ["1134567890", "(11) 3456-7890"],
  ])("%s vira %s", (input, expected) => {
    expect(formatPhone(input)).toBe(expected);
  });

  it("DDD 55 (RS) não é confundido com o código do país", () => {
    expect(formatPhone("55987654321")).toBe("(55) 98765-4321");
  });

  it("número colado com +55 não é cortado no meio (sem limite de 15 caracteres)", () => {
    expect(normalizePhoneDigits("+55 (11) 98765-4321")).toBe("11987654321");
  });

  it("vazio continua vazio", () => {
    expect(formatPhone("")).toBe("");
    expect(formatPhone(null)).toBe("");
  });
});

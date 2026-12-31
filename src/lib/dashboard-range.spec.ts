import { describe, it, expect } from "vitest";
import { getPresetRange } from "./dashboard-range";
import { getStoreTimezone } from "@/utils/date-timezone";

describe("dashboard-range e fuso da loja (Loja Pod)", () => {
  it("resolve fusos diferentes para cidades/UFs diferentes", () => {
    expect(getStoreTimezone({ city: "Campo Grande", state: "MS" })).toBe("America/Campo_Grande");
    expect(getStoreTimezone({ city: "São Paulo", state: "SP" })).toBe("America/Sao_Paulo");
    expect(getStoreTimezone({ city: "Rio Branco", state: "AC" })).toBe("America/Rio_Branco");
    expect(getStoreTimezone({ city: "Tabatinga", state: "AM" })).toBe("America/Eirunepe");
    expect(getStoreTimezone({ city: "Fernando de Noronha", state: "PE" })).toBe("America/Noronha");
  });

  it("calcula Hoje corretamente na virada de meia-noite UTC conforme o fuso da loja", () => {
    const now = new Date("2026-12-11T03:30:00.000Z"); // 23:30 em MS, 00:30 em SP, 22:30 em AC
    expect(getPresetRange("today", now, "America/Campo_Grande")).toEqual({
      start: "2026-12-10",
      end: "2026-12-10",
    });
    expect(getPresetRange("today", now, "America/Sao_Paulo")).toEqual({
      start: "2026-12-11",
      end: "2026-12-11",
    });
    expect(getPresetRange("today", now, "America/Rio_Branco")).toEqual({
      start: "2026-12-10",
      end: "2026-12-10",
    });
  });
});

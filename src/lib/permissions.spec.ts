import { beforeEach, describe, expect, it } from "vitest";
import { AUTH_STORAGE_KEY } from "@/lib/auth";
import { canAccessPath } from "./permissions";

const loginAsStaff = (permissions: string[]) =>
  localStorage.setItem(
    AUTH_STORAGE_KEY,
    JSON.stringify({ accessToken: "t", refreshToken: "r", user: { id: "u", name: "F", email: "f@x", role: "USER", storeId: "s1", permissions } }),
  );

describe("canAccessPath", () => {
  beforeEach(() => localStorage.clear());

  it("Acerto do Motoboy abre com Motoboys OU Caixa Atual", () => {
    loginAsStaff(["couriers"]);
    expect(canAccessPath("/financeiro/acerto-motoboy")).toBe(true);
    expect(canAccessPath("/financeiro/atual/acerto-motoboy")).toBe(true);
    loginAsStaff(["cash_current"]);
    expect(canAccessPath("/financeiro/acerto-motoboy")).toBe(true);
    expect(canAccessPath("/financeiro/atual/acerto-motoboy")).toBe(true);
    loginAsStaff(["products"]);
    expect(canAccessPath("/financeiro/acerto-motoboy")).toBe(false);
    expect(canAccessPath("/financeiro/atual/acerto-motoboy")).toBe(false);
  });

  it("Caixa Atual e Conferência do Dia só abrem com Caixa Atual (não abrem com só Motoboys)", () => {
    loginAsStaff(["couriers"]);
    expect(canAccessPath("/financeiro/atual")).toBe(false);
    expect(canAccessPath("/financeiro/atual/conferencia")).toBe(false);

    loginAsStaff(["cash_current"]);
    expect(canAccessPath("/financeiro/atual")).toBe(true);
    expect(canAccessPath("/financeiro/atual/conferencia")).toBe(true);
  });

  it("telas de uma só permissão continuam iguais", () => {
    loginAsStaff(["couriers"]);
    expect(canAccessPath("/motoboys")).toBe(true);
    expect(canAccessPath("/financeiro/conferencia")).toBe(false);
  });
});

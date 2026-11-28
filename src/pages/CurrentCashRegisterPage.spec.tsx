import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AUTH_STORAGE_KEY } from "@/lib/auth";

const findAllRegisters = vi.fn();
vi.mock("@/services/cash-register.service", () => ({
  cashRegisterService: {
    findAll: () => findAllRegisters(),
    getDailyCheck: vi.fn().mockResolvedValue({
      date: "2026-11-28",
      totalReceived: 0,
      orderCount: 0,
      methods: [],
      orders: [],
      transactions: [],
      unpaidOrders: [],
      unpaidTotal: 0,
      couriers: [],
    }),
  },
}));

const getSettlement = vi.fn();
vi.mock("@/services/courier-settlement.service", () => ({
  courierSettlementService: {
    get: () => getSettlement(),
  },
}));

vi.mock("@/services/socket", () => ({
  createStoreSocket: () => ({
    on: vi.fn(),
    disconnect: vi.fn(),
  }),
}));

import CurrentCashRegisterPage from "./CurrentCashRegisterPage";

const renderPage = (initialRoute = "/financeiro/atual", tab?: "caixa" | "conferencia" | "acerto-motoboy") =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[initialRoute]}>
        <CurrentCashRegisterPage tab={tab} />
      </MemoryRouter>
    </QueryClientProvider>,
  );

const loginAsStaff = (permissions: string[]) =>
  localStorage.setItem(
    AUTH_STORAGE_KEY,
    JSON.stringify({ accessToken: "t", refreshToken: "r", user: { id: "u", name: "F", email: "f@x", role: "USER", storeId: "s1", permissions } }),
  );

describe("CurrentCashRegisterPage", () => {
  beforeEach(() => {
    localStorage.clear();
    findAllRegisters.mockReset();
    getSettlement.mockReset();

    findAllRegisters.mockResolvedValue([]);
    getSettlement.mockResolvedValue({
      date: "2026-11-28",
      pixOnTerminal: false,
      couriers: [
        {
          courierId: "c1",
          courierName: "João",
          routeCount: 1,
          feeTotal: 10,
          orders: [
            {
              id: "o1",
              orderNumber: 1,
              customerName: "Ana",
              totalOrder: 50,
              method: "cash",
              status: "COMPLETED",
              paymentStatus: "PENDING",
              changeAmount: 0,
              amountProvided: null,
              isCash: true,
            },
          ],
          returnedOrders: [],
        },
        {
          courierId: "c2",
          courierName: "Carlos",
          routeCount: 1,
          feeTotal: 10,
          orders: [
            {
              id: "o2",
              orderNumber: 2,
              customerName: "Bia",
              totalOrder: 40,
              method: "pix",
              status: "COMPLETED",
              paymentStatus: "PENDING",
              changeAmount: 0,
              amountProvided: null,
              isCash: false,
            },
          ],
          returnedOrders: [],
        },
      ],
    });
  });

  it("mostra as 3 abas no topo com a contagem de pendências no Acerto", async () => {
    loginAsStaff(["cash_current"]);
    renderPage("/financeiro/atual");

    expect(await screen.findByRole("tab", { name: /^Caixa$/ })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Conferência do Dia/ })).toBeInTheDocument();
    expect(await screen.findByRole("tab", { name: /Acerto do Motoboy \(2\)/ })).toBeInTheDocument();
  });

  it("sem caixa aberto, a aba Caixa mostra aviso amigável", async () => {
    loginAsStaff(["cash_current"]);
    renderPage("/financeiro/atual");

    expect(await screen.findByText("Nenhum Caixa Aberto")).toBeInTheDocument();
  });

  it("aba Conferência do Dia funciona mesmo sem caixa aberto", async () => {
    loginAsStaff(["cash_current"]);
    renderPage("/financeiro/atual/conferencia", "conferencia");

    expect(await screen.findByRole("heading", { name: /Conferência do Dia/ })).toBeInTheDocument();
    expect(screen.queryByText("Nenhum Caixa Aberto")).not.toBeInTheDocument();
  });

  it("aba Acerto do Motoboy funciona mesmo sem caixa aberto", async () => {
    loginAsStaff(["cash_current"]);
    renderPage("/financeiro/atual/acerto-motoboy", "acerto-motoboy");

    expect(await screen.findByText("Pedidos de João")).toBeInTheDocument();
    expect(screen.queryByText("Nenhum Caixa Aberto")).not.toBeInTheDocument();
  });

  it("funcionário apenas com permissão de Motoboys vê somente a aba de Acerto do Motoboy", async () => {
    loginAsStaff(["couriers"]);
    renderPage("/financeiro/atual/acerto-motoboy", "acerto-motoboy");

    expect(await screen.findByRole("tab", { name: /Acerto do Motoboy/ })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /^Caixa$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Conferência do Dia/ })).not.toBeInTheDocument();
  });
});

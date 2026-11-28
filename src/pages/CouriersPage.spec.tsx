import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import CouriersPage from "./CouriersPage";
import { couriersService } from "@/services/couriers.service";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

vi.mock("react-router-dom", () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));

vi.mock("@/services/couriers.service", () => ({
  couriersService: {
    getCouriers: vi.fn(),
    createCourier: vi.fn(),
    updateCourier: vi.fn(),
    payCourier: vi.fn(),
  },
}));

const mockCouriers = [
  {
    id: "c1",
    name: "Eduardo Silva",
    phone: "66999868681",
    isActive: true,
    balance: 90,
  },
  {
    id: "c2",
    name: "Gui",
    phone: "66999301566",
    isActive: true,
    balance: 0,
  },
  {
    id: "c3",
    name: "Paulinho",
    phone: "66992297753",
    isActive: false,
    balance: 0,
  },
];

describe("CouriersPage", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    vi.mocked(couriersService.getCouriers).mockResolvedValue(mockCouriers);
  });

  it("renderiza os cards com avatar, nome, telefone e status", async () => {
    render(<CouriersPage />);
    expect(await screen.findByText("Eduardo Silva")).toBeInTheDocument();
    expect(screen.getByText("Gui")).toBeInTheDocument();
    expect(screen.getByText("Paulinho")).toBeInTheDocument();

    // Iniciais nos avatares
    expect(screen.getByText("ES")).toBeInTheDocument();
    expect(screen.getByText("GU")).toBeInTheDocument();
    expect(screen.getByText("PA")).toBeInTheDocument();

    // Status
    expect(screen.getAllByText("Ativo").length).toBe(2);
    expect(screen.getByText("Inativo")).toBeInTheDocument();
  });

  it("mostra 'Saldo a pagar' quando balance > 0 e 'Saldo zerado' quando balance == 0", async () => {
    render(<CouriersPage />);
    await screen.findByText("Eduardo Silva");

    expect(screen.getByText("Saldo a pagar")).toBeInTheDocument();
    expect(screen.getAllByText("Saldo zerado").length).toBe(2);

    const cardEduardo = screen.getByTestId("courier-card-c1");
    expect(within(cardEduardo).getByText(/R\$\s*90,00/)).toBeInTheDocument();
  });

  it("desabilita botão Pagar quando saldo é zero e habilita quando saldo > 0", async () => {
    render(<CouriersPage />);
    await screen.findByText("Eduardo Silva");

    const cardEduardo = screen.getByTestId("courier-card-c1");
    const payEduardo = within(cardEduardo).getByRole("button", { name: /Pagar/i });
    expect(payEduardo).toBeEnabled();

    const cardGui = screen.getByTestId("courier-card-c2");
    const payGui = within(cardGui).getByRole("button", { name: /Pagar/i });
    expect(payGui).toBeDisabled();
  });

  it("filtra a lista de motoboys pelo campo de busca", async () => {
    render(<CouriersPage />);
    await screen.findByText("Eduardo Silva");

    const searchInput = screen.getByPlaceholderText(/Buscar por nome ou telefone/);
    fireEvent.change(searchInput, { target: { value: "Eduardo" } });

    expect(screen.getByText("Eduardo Silva")).toBeInTheDocument();
    expect(screen.queryByText("Gui")).not.toBeInTheDocument();
    expect(screen.queryByText("Paulinho")).not.toBeInTheDocument();
  });

  it("alterna entre modo cards e modo lista (tabela)", async () => {
    render(<CouriersPage />);
    await screen.findByText("Eduardo Silva");

    expect(screen.getByTestId("courier-card-c1")).toBeInTheDocument();

    const listBtn = screen.getByTitle("Visualização em lista");
    fireEvent.click(listBtn);

    expect(screen.getByTestId("courier-row-c1")).toBeInTheDocument();
    expect(screen.queryByTestId("courier-card-c1")).not.toBeInTheDocument();
  });

  it("abre modal de pagamento ao clicar em Pagar", async () => {
    render(<CouriersPage />);
    await screen.findByText("Eduardo Silva");

    const cardEduardo = screen.getByTestId("courier-card-c1");
    const payEduardo = within(cardEduardo).getByRole("button", { name: /Pagar/i });
    fireEvent.click(payEduardo);

    expect(await screen.findByText(/Pagar Eduardo Silva/i)).toBeInTheDocument();
  });
});

import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PublicCourierRoutePage from "./PublicCourierRoutePage";
import { couriersService } from "@/services/couriers.service";

vi.mock("@/services/couriers.service", () => ({
  couriersService: {
    getPublicRoute: vi.fn(),
    startPublicRoute: vi.fn(),
  },
}));

describe("PublicCourierRoutePage", () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const mockRouteData = {
    id: "tx-1",
    token: "valid-token-123",
    amount: 35,
    description: "Rota 2 paradas",
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 40 * 60 * 60 * 1000).toISOString(),
    startedAt: null,
    returnToStore: true,
    store: {
      id: "store-1",
      name: "Pod Express",
      phone: "11988888888",
      address: "Rua Loja, 100 - Bairro, Cidade - SP",
      timezone: "America/Sao_Paulo",
      stopsCoordinates: {
        "order-1": { lat: -23.55, lng: -46.63, precision: "ROOFTOP" },
        "order-2": { lat: -23.56, lng: -46.64, precision: "APPROXIMATE" },
      },
    },
    courier: {
      id: "c-1",
      name: "Carlos",
      phone: "11999999999",
    },
    orders: [
      {
        id: "order-1",
        orderNumber: 101,
        status: "PENDING",
        customerName: "Maria Souza",
        customerPhone: "11977777777",
        street: "Av Paulista",
        number: "1000",
        neighborhood: "Bela Vista",
        city: "São Paulo",
        state: "SP",
        cep: "01310-100",
        totalOrder: 50,
        paymentMethod: "CASH",
        paymentStatus: "PENDING",
        amountProvided: 100,
        changeAmount: 50,
      },
      {
        id: "order-2",
        orderNumber: 102,
        status: "CONFIRMED",
        customerName: "João Pedro",
        customerPhone: "11966666666",
        street: "Rua Augusta",
        number: "500",
        neighborhood: "Consolação",
        city: "São Paulo",
        state: "SP",
        cep: "01305-000",
        totalOrder: 80,
        paymentMethod: "CREDIT_CARD",
        paymentStatus: "PAID",
      },
    ],
  };

  it("deve exibir cabeçalho com nome do motoboy, resumo de taxas e paradas", async () => {
    (couriersService.getPublicRoute as any).mockResolvedValue(mockRouteData);

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/rota/valid-token-123"]}>
          <Routes>
            <Route path="/rota/:token" element={<PublicCourierRoutePage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText(/Olá, Carlos/i)).toBeInTheDocument();
    expect(screen.getByText(/R\$\s*35,00/i)).toBeInTheDocument(); // Sua taxa
    expect(screen.getAllByText(/R\$\s*50,00/i).length).toBeGreaterThan(0); // Cobrar na rua e troco
    expect(screen.getByText(/#101/i)).toBeInTheDocument();
    expect(screen.getByText(/#102/i)).toBeInTheDocument();
    expect(screen.getByText(/Maria Souza/i)).toBeInTheDocument();
    expect(screen.getByText(/João Pedro/i)).toBeInTheDocument();
  });

  it("deve abrir diálogo de confirmação ao clicar em Iniciar Rota quando não iniciada", async () => {
    (couriersService.getPublicRoute as any).mockResolvedValue(mockRouteData);

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/rota/valid-token-123"]}>
          <Routes>
            <Route path="/rota/:token" element={<PublicCourierRoutePage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    const startBtn = await screen.findByRole("button", { name: /Iniciar Rota e Abrir no Maps/i });
    fireEvent.click(startBtn);

    expect(await screen.findByText(/Confirmar Saída para Entrega\?/i)).toBeInTheDocument();
  });

  it("deve exibir botões de Ligar e WhatsApp e traduzir forma de pagamento", async () => {
    (couriersService.getPublicRoute as any).mockResolvedValue(mockRouteData);

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/rota/valid-token-123"]}>
          <Routes>
            <Route path="/rota/:token" element={<PublicCourierRoutePage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText(/Maria Souza/i)).toBeInTheDocument();

    const wppButtons = screen.getAllByTitle(/Conversar no WhatsApp/i);
    expect(wppButtons.length).toBe(2);

    const phoneLinks = screen.getAllByTitle(/Ligar para o cliente/i);
    expect(phoneLinks.length).toBe(2);
    expect(phoneLinks[0]).toHaveAttribute("href", "tel:11977777777");

    // Forma de pagamento traduzida de CASH para Dinheiro
    expect(screen.getAllByText(/Dinheiro/i).length).toBeGreaterThan(0);
  });
});

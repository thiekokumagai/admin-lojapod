import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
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

    const startBtn = await screen.findByRole("button", { name: /^Iniciar Rota e Abrir no Maps$/i });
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

  describe("ajustes mobile e parcelamento", () => {
    const originalUserAgent = navigator.userAgent;
    const originalLocation = window.location;

    afterEach(() => {
      Object.defineProperty(navigator, "userAgent", {
        value: originalUserAgent,
        configurable: true,
      });
      Object.defineProperty(window, "location", {
        value: originalLocation,
        configurable: true,
      });
      vi.restoreAllMocks();
    });

    it("deve exibir parcelamento junto da forma de pagamento quando maior que 1x e omitir em 1x", async () => {
      const localQueryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      vi.mocked(couriersService.getPublicRoute).mockResolvedValue({
        ...mockRouteData,
        orders: [
          {
            ...mockRouteData.orders[0],
            id: "order-parcelado",
            orderNumber: 7609,
            paymentMethod: "credit",
            paymentStatus: "PENDING",
            installments: 2,
            totalOrder: 117.16,
            changeAmount: null,
          },
          {
            ...mockRouteData.orders[0],
            id: "order-avista",
            orderNumber: 7610,
            paymentMethod: "credit",
            paymentStatus: "PENDING",
            installments: 1,
            totalOrder: 50,
            changeAmount: null,
          },
        ],
      });

      render(
        <QueryClientProvider client={localQueryClient}>
          <MemoryRouter initialEntries={["/rota/token-parcelado"]}>
            <Routes>
              <Route path="/rota/:token" element={<PublicCourierRoutePage />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      );

      expect(await screen.findByText("Cartão de Crédito (2x)")).toBeInTheDocument();
      expect(screen.getByText("Cartão de Crédito")).toBeInTheDocument();
      expect(screen.queryByText("Cartão de Crédito (1x)")).not.toBeInTheDocument();
    });

    it("deve manter o marcador da letra da parada redondo com shrink-0", async () => {
      const localQueryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      vi.mocked(couriersService.getPublicRoute).mockResolvedValue(mockRouteData);

      render(
        <QueryClientProvider client={localQueryClient}>
          <MemoryRouter initialEntries={["/rota/token-badge"]}>
            <Routes>
              <Route path="/rota/:token" element={<PublicCourierRoutePage />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      );

      const badgeA = await screen.findByText("A");
      expect(badgeA).toHaveClass("w-7", "h-7", "rounded-full", "shrink-0");
    });

    it("Maps por parada e rota completa usam endereço completo (sem complemento), loja como origem e volta", async () => {
      Object.defineProperty(navigator, "userAgent", {
        value: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)",
        configurable: true,
      });
      const assignMock = vi.fn();
      Object.defineProperty(window, "location", {
        value: { ...originalLocation, assign: assignMock },
        configurable: true,
      });

      const localQueryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      vi.mocked(couriersService.getPublicRoute).mockResolvedValue({
        ...mockRouteData,
        startedAt: new Date().toISOString(),
        store: {
          ...mockRouteData.store,
          address: "Rua Loja, 100 - Bairro, Cidade - SP, Brasil",
          stopsCoordinates: {
            ...mockRouteData.store.stopsCoordinates,
            // Pino fixado à mão pela loja: vai como coordenada
            "order-2": { lat: -23.56, lng: -46.64, precision: "MANUAL", manual: true },
          },
        },
        orders: [{ ...mockRouteData.orders[0], complement: "Apto 42, portão azul" }, mockRouteData.orders[1]],
      });

      render(
        <QueryClientProvider client={localQueryClient}>
          <MemoryRouter initialEntries={["/rota/token-maps"]}>
            <Routes>
              <Route path="/rota/:token" element={<PublicCourierRoutePage />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      );

      await screen.findByText(/Rota iniciada às/i);
      const param = (url: string, key: string) => new URL(url).searchParams.get(key);

      fireEvent.click(screen.getAllByRole("button", { name: /^Google Maps$/i })[0]);
      const stopUrl = assignMock.mock.calls[0][0];
      expect(param(stopUrl, "destination")).toBe("Av Paulista, 1000 - Bela Vista, São Paulo - SP, Brasil");
      expect(param(stopUrl, "origin")).toBeNull();
      expect(stopUrl).not.toContain("Apto");

      fireEvent.click(screen.getAllByRole("button", { name: /^Waze$/i })[0]);
      expect(assignMock.mock.calls[1][0]).toBe(
        `https://waze.com/ul?q=${encodeURIComponent("Av Paulista, 1000 - Bela Vista, São Paulo - SP, Brasil")}&navigate=yes`
      );

      // Rota já iniciada: o botão principal abre a rota completa
      fireEvent.click(screen.getByRole("button", { name: /Rota iniciada às .* Abrir Maps/i }));
      const routeUrl = assignMock.mock.calls[2][0];
      expect(routeUrl.startsWith("https://www.google.com/maps/dir/?api=1&origin=")).toBe(true);
      expect(param(routeUrl, "origin")).toBe("Rua Loja, 100 - Bairro, Cidade - SP, Brasil");
      expect(param(routeUrl, "waypoints")).toBe(
        "Av Paulista, 1000 - Bela Vista, São Paulo - SP, Brasil|-23.56,-46.64"
      );
      expect(param(routeUrl, "destination")).toBe("Rua Loja, 100 - Bairro, Cidade - SP, Brasil");
      expect(param(routeUrl, "travelmode")).toBe("driving");
    });

    it("confirmar a saída abre a rota completa no Google Maps", async () => {
      Object.defineProperty(navigator, "userAgent", {
        value: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)",
        configurable: true,
      });
      const assignMock = vi.fn();
      Object.defineProperty(window, "location", {
        value: { ...originalLocation, assign: assignMock },
        configurable: true,
      });
      const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);

      const localQueryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      vi.mocked(couriersService.getPublicRoute).mockResolvedValue(mockRouteData);
      vi.mocked(couriersService.startPublicRoute).mockResolvedValue({} as never);

      render(
        <QueryClientProvider client={localQueryClient}>
          <MemoryRouter initialEntries={["/rota/token-mobile-nav"]}>
            <Routes>
              <Route path="/rota/:token" element={<PublicCourierRoutePage />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      );

      fireEvent.click(await screen.findByRole("button", { name: /Iniciar Rota e Abrir no Maps/i }));
      expect(assignMock).not.toHaveBeenCalled();
      fireEvent.click(await screen.findByRole("button", { name: /Sim, iniciar corrida/i }));

      await waitFor(() => expect(assignMock).toHaveBeenCalledTimes(1));
      const url = new URL(assignMock.mock.calls[0][0]);
      expect(url.searchParams.get("origin")).toBe("Rua Loja, 100 - Bairro, Cidade - SP");
      expect(url.searchParams.get("destination")).toBe("Rua Loja, 100 - Bairro, Cidade - SP");
      expect(openSpy).not.toHaveBeenCalled();
    });

    it("deve copiar o endereço completo da parada com feedback Copiado! individual", async () => {
      const writeTextMock = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: writeTextMock },
        configurable: true,
      });

      const localQueryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      vi.mocked(couriersService.getPublicRoute).mockResolvedValue({
        ...mockRouteData,
        orders: [
          {
            ...mockRouteData.orders[0],
            complement: "Apto 42",
          },
          mockRouteData.orders[1],
        ],
      });

      render(
        <QueryClientProvider client={localQueryClient}>
          <MemoryRouter initialEntries={["/rota/token-copy-1"]}>
            <Routes>
              <Route path="/rota/:token" element={<PublicCourierRoutePage />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      );

      const copyButtons = await screen.findAllByRole("button", { name: /Copiar endereço/i });
      expect(copyButtons).toHaveLength(2);

      fireEvent.click(copyButtons[0]);

      expect(writeTextMock).toHaveBeenCalledWith(
        "Av Paulista, 1000 - Bela Vista"
      );
      expect(await screen.findByText("Copiado!")).toBeInTheDocument();
      // A segunda parada continua com "Copiar"
      expect(screen.getAllByText("Copiar")).toHaveLength(1);
    });

    it("deve usar fallback execCommand quando navigator.clipboard falhar ou não existir", async () => {
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: vi.fn().mockRejectedValue(new Error("NotAllowedError")) },
        configurable: true,
      });
      const execCommandMock = vi.fn().mockReturnValue(true);
      Object.defineProperty(document, "execCommand", {
        value: execCommandMock,
        configurable: true,
      });

      const localQueryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      vi.mocked(couriersService.getPublicRoute).mockResolvedValue(mockRouteData);

      render(
        <QueryClientProvider client={localQueryClient}>
          <MemoryRouter initialEntries={["/rota/token-copy-fallback"]}>
            <Routes>
              <Route path="/rota/:token" element={<PublicCourierRoutePage />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      );

      const copyButtons = await screen.findAllByRole("button", { name: /Copiar endereço/i });
      fireEvent.click(copyButtons[1]);

      expect(await screen.findByText("Copiado!")).toBeInTheDocument();
      expect(execCommandMock).toHaveBeenCalledWith("copy");
    });
  });
});

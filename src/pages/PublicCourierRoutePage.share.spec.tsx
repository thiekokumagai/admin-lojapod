import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PublicCourierRoutePage from "./PublicCourierRoutePage";
import PublicCourierRouteEntryPage from "./PublicCourierRouteEntryPage";
import { couriersService } from "@/services/couriers.service";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/services/couriers.service", () => ({
  couriersService: {
    getPublicRoute: vi.fn(),
    startPublicRoute: vi.fn(),
    acceptPublicRoute: vi.fn(),
    deliverPublicRouteOrder: vi.fn(),
  },
}));

const svc = couriersService as unknown as Record<string, ReturnType<typeof vi.fn>>;

const preview = {
  id: "tx-1",
  amount: 25,
  status: "OPEN",
  access: "PREVIEW",
  startedAt: null,
  store: { name: "Pod Express", stopsCoordinates: {} },
  courier: null,
  deliveries: {},
  orders: [
    { id: "o-1", orderNumber: 101, status: "CONFIRMED", neighborhood: "Centro", city: "Sinop" },
    { id: "o-2", orderNumber: 102, status: "CONFIRMED", neighborhood: "Jardim", city: "Sinop" },
  ],
};

const full = (deliveries: Record<string, unknown> = {}, o1Status = "DISPATCHED") => ({
  ...preview,
  status: "ASSIGNED",
  access: "FULL",
  startedAt: new Date().toISOString(),
  courier: { id: "c-1", name: "Carlos", phone: "66999990000" },
  deliveries,
  orders: [
    {
      id: "o-1",
      orderNumber: 101,
      status: o1Status,
      customerName: "Maria Souza",
      customerPhone: "66977777777",
      street: "Rua A",
      number: "10",
      neighborhood: "Centro",
      city: "Sinop",
      totalOrder: 50,
      paymentMethod: "cash",
      paymentStatus: "PENDING",
    },
    {
      id: "o-2",
      orderNumber: 102,
      status: "DISPATCHED",
      customerName: "João Pedro",
      customerPhone: "66966666666",
      street: "Rua B",
      number: "20",
      neighborhood: "Jardim",
      city: "Sinop",
      totalOrder: 80,
      paymentMethod: "credit",
      paymentStatus: "PAID",
    },
  ],
});

function LocationProbe() {
  const location = useLocation();
  return <span data-testid="location">{location.pathname + location.search}</span>;
}

function renderPage(entry = "/rota/tok-1") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/rota/:token" element={<PublicCourierRoutePage />} />
          <Route path="/rota/:token/entrar" element={<PublicCourierRouteEntryPage />} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("PublicCourierRoutePage: rota compartilhada no grupo", () => {
  beforeEach(() => {
    localStorage.clear();
    Object.values(svc).forEach((fn) => fn.mockReset());
  });
  afterEach(() => localStorage.clear());

  it("rota aberta mostra só bairros, paradas e taxa, com nome e telefone salvos já preenchidos", async () => {
    localStorage.setItem("courier-route:identity", JSON.stringify({ name: "Carlos", phone: "66999990000" }));
    svc.getPublicRoute.mockResolvedValue(preview);

    renderPage();

    expect(await screen.findByText("Rota disponível")).toBeInTheDocument();
    expect(screen.getByText("Centro - Sinop")).toBeInTheDocument();
    expect(screen.getByText("Jardim - Sinop")).toBeInTheDocument();
    expect(screen.getByText("R$ 25,00")).toBeInTheDocument();
    expect(screen.getByLabelText("Nome")).toHaveValue("Carlos");
    expect(screen.getByLabelText("Telefone / WhatsApp")).toHaveValue("(66) 99999-0000");
    expect(screen.getByRole("button", { name: "Aceitar rota" })).toBeEnabled();
    expect(svc.getPublicRoute).toHaveBeenCalledWith("tok-1");
    // O formulário fica no link de entrada, não na página da rota
    expect(screen.getByTestId("location")).toHaveTextContent("/rota/tok-1/entrar");
  });

  it("link do grupo (/entrar) volta para a rota depois de aceitar", async () => {
    let accepted = false;
    svc.getPublicRoute.mockImplementation(() => Promise.resolve(accepted ? full() : preview));
    svc.acceptPublicRoute.mockImplementation(() => {
      accepted = true;
      return Promise.resolve({ resumed: false, courier: { id: "c-1", name: "Carlos" } });
    });

    renderPage("/rota/tok-1/entrar");
    fireEvent.change(await screen.findByLabelText("Nome"), { target: { value: "Carlos" } });
    fireEvent.change(screen.getByLabelText("Telefone / WhatsApp"), { target: { value: "66999990000" } });
    fireEvent.click(screen.getByRole("button", { name: "Aceitar rota" }));

    expect(await screen.findByText("Olá, Carlos")).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveProperty("textContent", "/rota/tok-1");
  });

  it("telefone já cadastrado com outro nome: depois de aceitar vai para a rota e ela abre de novo ao recarregar", async () => {
    // Depois do aceite a rota tem motoboy: a API abre a rota completa só com o link (sem chave).
    let accepted = false;
    svc.getPublicRoute.mockImplementation(() => Promise.resolve(accepted ? full() : preview));
    svc.acceptPublicRoute.mockImplementation(() => {
      accepted = true;
      return Promise.resolve({ resumed: false, courier: { id: "c-1", name: "Carlos", phone: "(66) 99999-0000" } });
    });

    const first = renderPage("/rota/tok-1/entrar");
    fireEvent.change(await screen.findByLabelText("Nome"), { target: { value: "Carlinhos" } });
    fireEvent.change(screen.getByLabelText("Telefone / WhatsApp"), { target: { value: "66999990000" } });
    fireEvent.click(screen.getByRole("button", { name: "Aceitar rota" }));

    expect(await screen.findByText("Olá, Carlos")).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveProperty("textContent", "/rota/tok-1");
    expect(screen.getByText("Maria Souza")).toBeInTheDocument();

    // Recarregar (outro celular, nada salvo) abre a rota, sem formulário
    first.unmount();
    localStorage.clear();
    renderPage("/rota/tok-1");
    expect(await screen.findByText("Olá, Carlos")).toBeInTheDocument();
    expect(screen.queryByLabelText("Nome")).not.toBeInTheDocument();
  });

  it("link da rota já atribuída abre direto, sem chave e sem nome e telefone", async () => {
    svc.getPublicRoute.mockResolvedValue(full());

    renderPage("/rota/tok-1");

    expect(await screen.findByText("Olá, Carlos")).toBeInTheDocument();
    expect(screen.queryByLabelText("Nome")).not.toBeInTheDocument();
    expect(svc.getPublicRoute).toHaveBeenCalledWith("tok-1");
    expect(screen.getByTestId("location")).toHaveProperty("textContent", "/rota/tok-1");
  });

  it("rota que já tem motoboy: o link de entrada pula o formulário", async () => {
    svc.getPublicRoute.mockResolvedValue(full());

    renderPage("/rota/tok-1/entrar");

    expect(await screen.findByText("Olá, Carlos")).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveProperty("textContent", "/rota/tok-1");
  });

  it("aceitar guarda nome e telefone no celular (para o próximo formulário) e abre a rota completa sem chave", async () => {
    let accepted = false;
    svc.getPublicRoute.mockImplementation(() => Promise.resolve(accepted ? full() : preview));
    svc.acceptPublicRoute.mockImplementation(() => {
      accepted = true;
      return Promise.resolve({ resumed: false, courier: { id: "c-1", name: "Carlos" } });
    });

    renderPage();
    fireEvent.change(await screen.findByLabelText("Nome"), { target: { value: "Carlos" } });
    fireEvent.change(screen.getByLabelText("Telefone / WhatsApp"), { target: { value: "66999990000" } });
    fireEvent.click(screen.getByRole("button", { name: "Aceitar rota" }));

    expect(await screen.findByText("Olá, Carlos")).toBeInTheDocument();
    expect(svc.acceptPublicRoute).toHaveBeenCalledWith("tok-1", { name: "Carlos", phone: "(66) 99999-0000" });
    expect(JSON.parse(localStorage.getItem("courier-route:identity") || "{}")).toEqual({
      name: "Carlos",
      phone: "(66) 99999-0000",
    });
  });

  it("mostra o motivo quando não consegue entrar (ex.: já tem rota em andamento)", async () => {
    svc.getPublicRoute.mockResolvedValue(preview);
    svc.acceptPublicRoute.mockRejectedValue(new Error("Você já tem uma rota em andamento."));

    renderPage();
    fireEvent.change(await screen.findByLabelText("Nome"), { target: { value: "Carlos" } });
    fireEvent.change(screen.getByLabelText("Telefone / WhatsApp"), { target: { value: "66999990000" } });
    fireEvent.click(screen.getByRole("button", { name: "Aceitar rota" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Você já tem uma rota em andamento.");
  });

  it("rota com motoboy desativado fica na prévia, no link de entrada", async () => {
    svc.getPublicRoute.mockResolvedValue({ ...preview, status: "ASSIGNED", courier: { name: "Carlos" } });

    renderPage();

    expect(await screen.findByRole("button", { name: "Entrar na rota" })).toBeInTheDocument();
  });

  it("'Entregue' só marca a entrega como concluída, deixando o recebimento em aberto para conferência no acerto", async () => {
    let delivered = false;
    svc.getPublicRoute.mockImplementation(() =>
      Promise.resolve(
        delivered
          ? full({ "o-1": { deliveredAt: "2026-12-01T22:42:00.000Z" } }, "COMPLETED")
          : full(),
      ),
    );
    svc.deliverPublicRouteOrder.mockImplementation(() => {
      delivered = true;
      return Promise.resolve({ orderId: "o-1" });
    });

    renderPage();
    expect(await screen.findByTestId("amount-to-settle")).toHaveTextContent("R$ 0,00");

    fireEvent.click(screen.getAllByRole("button", { name: /Entregue/ })[0]);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).queryByRole("radiogroup")).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirmar entrega" }));

    await waitFor(() =>
      expect(svc.deliverPublicRouteOrder).toHaveBeenCalledWith("tok-1", { orderId: "o-1" }),
    );
    expect(await screen.findByText(/Entregue às/)).toBeInTheDocument();
    expect(screen.getByTestId("amount-to-settle")).toHaveTextContent("R$ 50,00");
  });

  it("pedido pago online só pede confirmação de entrega sem perguntar pagamento", async () => {
    svc.getPublicRoute.mockResolvedValue(full());

    renderPage();
    const buttons = await screen.findAllByRole("button", { name: /Entregue/ });
    fireEvent.click(buttons[1]);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/já foi pago online/i)).toBeInTheDocument();
    expect(within(dialog).queryByRole("radiogroup")).not.toBeInTheDocument();
  });
});

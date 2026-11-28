import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const get = vi.fn();
const receive = vi.fn();
const returnOrder = vi.fn();
vi.mock("@/services/courier-settlement.service", () => ({
  courierSettlementService: {
    get: (...a: unknown[]) => get(...a),
    receive: (...a: unknown[]) => receive(...a),
    returnOrder: (...a: unknown[]) => returnOrder(...a),
  },
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import CourierSettlementPage from "./CourierSettlementPage";

const order = (n: number, method: string, totalOrder: number, extra: Record<string, unknown> = {}) => ({
  id: `o${n}`, orderNumber: n, customerName: `Cliente ${n}`, neighborhood: "Centro", paymentMethod: method, method,
  status: "COMPLETED", paymentStatus: "PENDING", totalOrder, changeAmount: 0, amountProvided: null,
  isCash: method === "cash", ...extra,
});

const renderPage = (client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) =>
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/financeiro/acerto-motoboy?date=2026-11-28"]}>
        <CourierSettlementPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );

describe("CourierSettlementPage", () => {
  beforeEach(() => {
    localStorage.clear();
    [get, receive, returnOrder].forEach((m) => m.mockReset());
    get.mockResolvedValue({
      date: "2026-11-28",
      pixOnTerminal: false,
      couriers: [
        {
          courierId: "c1", courierName: "João", routeCount: 1, feeTotal: 12,
          orders: [
            order(1, "credit", 50),
            order(2, "cash", 80, { changeAmount: 20 }),
            order(3, "pix", 40, { paymentStatus: "PAID" }),
            order(4, "debit", 42, { status: "DISPATCHED" }),
          ],
          returnedOrders: [order(9, "cash", 60, { status: "CONFIRMED", changeAmount: 30 })],
        },
        { courierId: "c2", courierName: "Ana", routeCount: 1, feeTotal: 8, orders: [], returnedOrders: [] },
      ],
    });
    receive.mockResolvedValue({ received: [{ orderId: "o1", orderNumber: 1 }], total: 50 });
    returnOrder.mockResolvedValue({ orderId: "o4", orderNumber: 4, status: "CONFIRMED" });
  });

  it("mostra os pedidos do motoboy, o que já foi recebido e os que voltaram", async () => {
    renderPage();
    expect(await screen.findByText("Pedidos de João")).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith("2026-11-28");
    expect(screen.getByRole("tab", { name: /João · 3 a acertar/ })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Ana ✓/ })).toBeInTheDocument();
    expect(screen.getByText(/Voltaram sem entregar \(1\)/)).toBeInTheDocument();
    expect(screen.getByText(/troco R\$\s*30,00 volta com ele/)).toBeInTheDocument();
  });

  it("Recebido manda só o pedido, com a forma trocada quando o cliente pagou diferente", async () => {
    renderPage();
    await screen.findByText("Pedidos de João");
    fireEvent.change(screen.getByLabelText("Forma de pagamento do pedido #1"), { target: { value: "debit" } });
    const card = screen.getByTestId("order-card-1");
    fireEvent.click(within(card).getByRole("button", { name: /Recebido/ }));
    await waitFor(() => expect(receive).toHaveBeenCalledWith([{ orderId: "o1", paymentMethod: "debit" }]));
  });

  it("Receber todos pede confirmação e manda todos os pendentes num lote", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    renderPage();
    await screen.findByText("Pedidos de João");
    fireEvent.click(screen.getByRole("button", { name: /Receber todos \(3\)/ }));
    expect(confirm).toHaveBeenCalled();
    await waitFor(() =>
      expect(receive).toHaveBeenCalledWith([{ orderId: "o1" }, { orderId: "o2" }, { orderId: "o4" }]),
    );
    confirm.mockRestore();
  });

  it("Voltou só aparece em pedido não entregue e pede confirmação", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    renderPage();
    await screen.findByText("Pedidos de João");
    const buttons = screen.getAllByRole("button", { name: /Voltou/ });
    expect(buttons).toHaveLength(1);
    fireEvent.click(buttons[0]);
    await waitFor(() => expect(returnOrder).toHaveBeenCalledWith("o4"));
    confirm.mockRestore();
  });

  it("confere o que ele trouxe por forma: dinheiro com troco, crédito e débito", async () => {
    renderPage();
    await screen.findByText("Pedidos de João");
    // Dinheiro: 80 + troco 20 + troco 30 do que voltou = 130
    fireEvent.change(screen.getByLabelText("Valor trazido em Dinheiro"), { target: { value: "13000" } });
    fireEvent.change(screen.getByLabelText("Valor trazido em Cartão de crédito"), { target: { value: "5000" } });
    fireEvent.change(screen.getByLabelText("Valor trazido em Cartão de débito"), { target: { value: "4200" } });
    expect(screen.getByLabelText("Valor trazido em Dinheiro")).toHaveValue("130,00");
    expect(screen.getByText("Confere")).toBeInTheDocument();

    // Desligar o troco da gaveta: esperado do dinheiro cai para 80 → sobrando 50
    fireEvent.click(screen.getByLabelText("O troco que o motoboy leva sai da gaveta"));
    expect(screen.getAllByText(/\+R\$\s*50,00/).length).toBeGreaterThan(0);

    const saved = Object.keys(localStorage).find((k) => k.startsWith("courier-settlement:"));
    expect(saved).toContain(":2026-11-28:c1");
  });

  it("explica o que dá baixa no sistema e o que só confere", async () => {
    renderPage();
    await screen.findByText("Pedidos de João");
    expect(screen.getByText(/dão baixa no sistema: o pedido fica pago e entra no caixa de hoje/)).toBeInTheDocument();
    expect(screen.getByText(/só confere, não grava nada/)).toBeInTheDocument();
  });

  it("loja com Pix na maquininha: a forma aparece com esse nome e a linha pede o valor", async () => {
    const data = await get.getMockImplementation()?.();
    get.mockResolvedValue({ ...(data as object), pixOnTerminal: true });
    renderPage();
    await screen.findByText("Pedidos de João");
    const select = screen.getByLabelText("Forma de pagamento do pedido #1");
    expect(within(select).getByRole("option", { name: "Pix na maquininha" })).toBeInTheDocument();
    expect(screen.getByLabelText("Valor trazido em Pix na maquininha")).toBeInTheDocument();
    expect(screen.queryByText(/Pix cai direto na conta/)).not.toBeInTheDocument();
  });

  it("quando o esperado muda com valor de Trouxe já digitado, mostra 'atualizado agora'", async () => {
    localStorage.setItem("courier-settlement:store:2026-11-28:c1", JSON.stringify({ cash: "100,00" }));
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    renderPage(queryClient);
    await screen.findByText("Pedidos de João");

    // Botão manual de atualizar não deve existir (usa websocket em tempo real)
    expect(screen.queryByRole("button", { name: "Atualizar" })).not.toBeInTheDocument();

    const data = await get.getMockImplementation()?.();
    get.mockResolvedValue({
      ...(data as object),
      couriers: [
        {
          ...(data as any).couriers[0],
          orders: [
            ...(data as any).couriers[0].orders,
            order(5, "cash", 30),
          ],
        },
      ],
    });

    queryClient.invalidateQueries({ queryKey: ["courier-settlement", "2026-11-28"] });
    expect(await screen.findByText("atualizado agora")).toBeInTheDocument();
  });
});

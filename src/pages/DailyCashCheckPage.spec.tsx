import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getDailyCheck = vi.fn();
vi.mock("@/services/cash-register.service", () => ({
  cashRegisterService: { getDailyCheck: (date: string) => getDailyCheck(date) },
}));

import DailyCashCheckPage from "./DailyCashCheckPage";

const renderPage = (client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) =>
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <DailyCashCheckPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );

const baseData = {
  date: "2026-11-28",
  totalReceived: 150,
  orderCount: 2,
  methods: [
    { method: "Dinheiro", total: 50, orderCount: 1 },
    { method: "pix", total: 100, orderCount: 1 },
  ],
  orders: [
    { id: "o1", orderNumber: 10, customerName: "Ana", paymentMethod: "Dinheiro", totalReceived: 50, paymentDate: null },
    { id: "o2", orderNumber: 11, customerName: "Bia", paymentMethod: "pix", totalReceived: 100, paymentDate: null },
  ],
  transactions: [],
  unpaidOrders: [
    {
      id: "u1", orderNumber: 12, customerName: "Caio", paymentMethod: "cash", status: "DISPATCHED",
      totalOrder: 33, createdAt: "2026-11-28T15:00:00.000Z", courierId: "c1", courierName: "João",
    },
  ],
  unpaidTotal: 33,
  couriers: [
    { courierId: "c1", courierName: "João", pendingCount: 2, pendingTotal: 180, pendingChange: 50, pendingCard: 85 },
    { courierId: "c2", courierName: "Ana", pendingCount: 0, pendingTotal: 0, pendingChange: 0, pendingCard: 0 },
  ],
};

describe("DailyCashCheckPage", () => {
  beforeEach(() => {
    localStorage.clear();
    getDailyCheck.mockReset();
    getDailyCheck.mockResolvedValue(baseData);
  });

  it("mostra o aviso de acerto pendente com o valor e o link para o acerto", async () => {
    renderPage();
    const notice = await screen.findByTestId("couriers-notice");
    expect(notice).toHaveTextContent(/1 com acerto pendente \(R\$\s*180,00 em pedidos sem baixa\)/);
    expect(screen.getByRole("link", { name: "Acertar motoboys" })).toHaveAttribute(
      "href",
      expect.stringMatching(/^\/financeiro\/atual\/acerto-motoboy\?date=\d{4}-\d{2}-\d{2}$/),
    );
  });

  it("com tudo acertado, o aviso vira 'tudo acertado'", async () => {
    getDailyCheck.mockResolvedValue({ ...baseData, couriers: [{ ...baseData.couriers[1] }] });
    renderPage();
    expect(await screen.findByTestId("couriers-notice")).toHaveTextContent("Motoboys: tudo acertado ✓");
    expect(screen.queryByRole("link", { name: "Acertar motoboys" })).not.toBeInTheDocument();
  });

  it("não tem mais botão Voltou nem conferência de motoboy na tela", async () => {
    renderPage();
    await screen.findByTestId("couriers-notice");
    expect(screen.queryByRole("button", { name: /Voltou/ })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Dinheiro entregue por/)).not.toBeInTheDocument();
  });

  it("com o troco saindo da gaveta, mostra o troco que está com os motoboys no Dinheiro", async () => {
    renderPage();
    expect(await screen.findByText(/Troco com motoboys: R\$\s*50,00/)).toBeInTheDocument();
    expect(screen.getByText(/Maquininha com motoboys ainda sem acerto: R\$\s*85,00/)).toBeInTheDocument();
  });

  it("sem o troco da gaveta (opção do acerto desligada), a linha do troco some", async () => {
    localStorage.setItem("courier-change-from-drawer:store", "false");
    renderPage();
    await screen.findByTestId("couriers-notice");
    expect(screen.queryByText(/Troco com motoboys/)).not.toBeInTheDocument();
  });

  it("pedidos sem baixa ficam num resumo fechado, com a etiqueta e o link do motoboy", async () => {
    renderPage();
    const summary = await screen.findByText(/1 pedido\(s\) sem baixa · R\$\s*33,00/);
    expect(summary.closest("details")).not.toHaveAttribute("open");
    expect(screen.getByRole("link", { name: /João · acertar/ })).toHaveAttribute(
      "href",
      expect.stringContaining("&courier=c1"),
    );
  });

  it("quando o esperado muda com valor contado já digitado, mostra 'atualizado agora'", async () => {
    localStorage.setItem(
      "daily-cash-check:store:2026-11-28",
      JSON.stringify({ changeFund: "", counted: { Dinheiro: "50,00" } }),
    );
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    renderPage(queryClient);
    await screen.findByText("Dinheiro");

    // Botão manual de atualizar não deve existir (usa websocket em tempo real)
    expect(screen.queryByRole("button", { name: "Atualizar" })).not.toBeInTheDocument();

    // Nova resposta com total de Dinheiro alterado
    getDailyCheck.mockResolvedValue({
      ...baseData,
      methods: [
        { method: "Dinheiro", total: 80, orderCount: 2 },
        { method: "pix", total: 100, orderCount: 1 },
      ],
    });

    queryClient.invalidateQueries({ queryKey: ["daily-cash-check", "2026-11-28"] });
    expect(await screen.findByText("atualizado agora")).toBeInTheDocument();
  });

  it("mostra o recebido por forma e calcula a diferença do que foi contado", async () => {
    renderPage();
    await waitFor(() => expect(screen.getByLabelText("Valor contado em Dinheiro")).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText("Valor contado em Dinheiro"), { target: { value: "45,00" } });
    fireEvent.change(screen.getByLabelText("Valor contado em Pix"), { target: { value: "100,00" } });

    expect(screen.getByText("Faltando")).toBeInTheDocument();
    expect(screen.getByText("Confere")).toBeInTheDocument();
    expect(screen.getAllByText(/-R\$\s*5,00|R\$\s*-5,00/).length).toBeGreaterThan(0);
  });

  it("guarda a contagem do dia no navegador", async () => {
    renderPage();
    await waitFor(() => expect(screen.getByLabelText("Valor contado em Dinheiro")).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText("Valor contado em Dinheiro"), { target: { value: "5000" } });

    const saved = Object.entries(localStorage).find(([k]) => k.startsWith("daily-cash-check:"));
    expect(saved).toBeDefined();
    expect(JSON.parse(saved![1] as string).counted.Dinheiro).toBe("50,00");
  });
});

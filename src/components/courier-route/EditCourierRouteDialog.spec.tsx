import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import EditCourierRouteDialog from "./EditCourierRouteDialog";
import { couriersService } from "@/services/couriers.service";
import { buildCourierRouteUrl, buildRouteEntryUrl } from "@/utils/courier-route";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/services/couriers.service", () => ({
  couriersService: { editRouteOrders: vi.fn() },
}));

const edit = couriersService.editRouteOrders as unknown as ReturnType<typeof vi.fn>;

const route = {
  txId: "tx-1",
  courierName: "Carlos",
  orders: [
    { id: "o-1", orderNumber: 101, status: "CONFIRMED", customerName: "Maria", neighborhood: "Centro" },
    { id: "o-2", orderNumber: 102, status: "COMPLETED", customerName: "João", neighborhood: "Jardim" },
  ],
};

function renderDialog(onOpenChange = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <EditCourierRouteDialog
        route={route}
        availableOrders={[{ id: "o-3", orderNumber: 103, status: "PENDING", customerName: "Ana", neighborhood: "Setor" }]}
        coordinatesFor={(id) => (id === "o-3" ? { lat: 1, lng: 2 } : null)}
        onOpenChange={onOpenChange}
      />
    </QueryClientProvider>,
  );
  return { onOpenChange };
}

describe("EditCourierRouteDialog", () => {
  beforeEach(() => edit.mockReset());

  it("pedido entregue não pode ser tirado", () => {
    renderDialog();
    expect(screen.getByLabelText("Tirar o pedido #102 da rota")).toBeDisabled();
    expect(screen.getByLabelText("Tirar o pedido #101 da rota")).toBeEnabled();
    expect(screen.getByRole("button", { name: "Salvar alterações" })).toBeDisabled();
  });

  it("envia o que sai e o que entra, com as coordenadas da parada nova", async () => {
    edit.mockResolvedValue({ id: "tx-1" });
    const { onOpenChange } = renderDialog();

    fireEvent.click(screen.getByLabelText("Tirar o pedido #101 da rota"));
    fireEvent.click(screen.getByLabelText("Incluir o pedido #103 na rota"));
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));

    await waitFor(() =>
      expect(edit).toHaveBeenCalledWith("tx-1", {
        addOrderIds: ["o-3"],
        removeOrderIds: ["o-1"],
        stopsCoordinates: { "o-3": { lat: 1, lng: 2 } },
      }),
    );
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });
});

describe("links da rota", () => {
  it("motoboy atribuído recebe o link direto, sem chave; grupo recebe o link de entrada", () => {
    expect(buildCourierRouteUrl("https://x", "tok")).toBe("https://x/rota/tok");
    expect(buildCourierRouteUrl("https://x", null)).toBe("");
    expect(buildRouteEntryUrl("https://x", "tok")).toBe("https://x/rota/tok/entrar");
    expect(buildRouteEntryUrl("https://x", null)).toBe("");
  });
});

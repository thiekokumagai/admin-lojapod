import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import DeliveryMapPage from "./DeliveryMapPage";
import { couriersService, type CourierRoute } from "@/services/couriers.service";

const openWhatsAppShare = vi.fn();
const openWhatsApp = vi.fn();

vi.mock("@/utils/whatsapp", () => ({
  formatWhatsAppNumber: (p: string) => p,
  openWhatsApp: (...args: unknown[]) => openWhatsApp(...args),
  openWhatsAppShare: (text: string) => openWhatsAppShare(text),
}));
vi.mock("@react-google-maps/api", () => ({
  GoogleMap: ({ children }: { children?: React.ReactNode }) => <div data-testid="map">{children}</div>,
  Marker: () => null,
  InfoWindow: () => null,
  DirectionsRenderer: () => null,
}));
vi.mock("@/components/OrderDetailDrawer", () => ({ default: () => null }));
vi.mock("@/services/socket", () => ({ createStoreSocket: () => ({ on: vi.fn(), disconnect: vi.fn() }) }));
const SETTINGS = vi.hoisted(() => ({ data: {} }));
vi.mock("@/hooks/useSettings", () => ({ useSettings: () => SETTINGS }));
// Status atual do pedido na lista do mapa (o teste de cancelamento troca e re-renderiza).
// Como no react-query, o mesmo estado devolve o MESMO objeto (senão os efeitos do mapa entram em laço).
const ordersState = vi.hoisted(() => ({
  status: "PENDING",
  courierTransactionId: "tx1" as string | null,
  cacheKey: "",
  cached: null as unknown,
}));
vi.mock("@/hooks/useOrders", () => ({
  useOrders: () => {
    const key = `${ordersState.status}|${ordersState.courierTransactionId}`;
    if (ordersState.cacheKey !== key) {
      ordersState.cacheKey = key;
      ordersState.cached = buildOrdersResult();
    }
    return ordersState.cached;
  },
}));
function buildOrdersResult() {
  return {
    isLoading: false,
    data: {
      data: [
        {
          id: "o1",
          orderNumber: 7684,
          customerName: "Cliente Teste",
          status: ordersState.status,
          deliveryModality: "DELIVERY",
          paymentMethod: "pix",
          paymentStatus: "PENDING",
          totalOrder: 50,
          street: "Rua A",
          number: "10",
          neighborhood: "Centro",
          city: "Cidade",
          state: "MS",
          cep: "79000000",
          courierTransactionId: ordersState.courierTransactionId,
        },
      ],
    },
  };
}
vi.mock("@/services/couriers.service", () => ({
  couriersService: {
    getCouriers: vi.fn(async () => []),
    getRoutes: vi.fn(),
    registerFee: vi.fn(),
    deleteTransaction: vi.fn(),
  },
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

// Só o necessário do Google Maps para o mapa renderizar e geocodificar no jsdom.
const testWindow = window as unknown as { google?: unknown; __googleMapsLoaded?: boolean };

const openRoute = (over: Partial<CourierRoute> = {}): CourierRoute => ({
  id: "tx1",
  amount: 15,
  publicToken: "tok123",
  routeMetadata: { status: "OPEN", orderIds: ["o1"] },
  courierId: null,
  courierName: null,
  orders: [{ id: "o1", orderNumber: 7684, status: "PENDING" }],
  ...over,
});

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <DeliveryMapPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );

describe("DeliveryMapPage — compartilhar rota aberta", () => {
  beforeEach(() => {
    ordersState.status = "PENDING";
    ordersState.courierTransactionId = "tx1";
    openWhatsAppShare.mockClear();
    openWhatsApp.mockClear();
    testWindow.__googleMapsLoaded = true;
    testWindow.google = {
      maps: {
        SymbolPath: { CIRCLE: 0 },
        Size: class {},
        Point: class {},
        Geocoder: class {
          geocode(_req: unknown, cb: (r: unknown, s: string) => void) {
            cb([{ geometry: { location: { lat: () => -20.5, lng: () => -54.6 }, location_type: "ROOFTOP" }, place_id: "p1" }], "OK");
          }
        },
      },
    };
  });

  afterEach(() => {
    delete testWindow.google;
    delete testWindow.__googleMapsLoaded;
  });

  it("abre o compartilhamento do WhatsApp com o link da rota, sem número", async () => {
    vi.mocked(couriersService.getRoutes).mockResolvedValue([openRoute()]);
    renderPage();

    expect(await screen.findByText("Aguardando motoboy", {}, { timeout: 3000 })).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: /^Compartilhar$/ }));

    expect(openWhatsAppShare).toHaveBeenCalledTimes(1);
    const text = openWhatsAppShare.mock.calls[0][0] as string;
    expect(text).toContain(`${window.location.origin}/rota/tok123`);
    expect(text).toContain("Centro");
    expect(text).not.toContain("Cliente Teste");
    expect(openWhatsApp).not.toHaveBeenCalled();
  });

  it("pedido cancelado numa rota aberta sai da rota: o card 'Aguardando motoboy' some", async () => {
    vi.mocked(couriersService.getRoutes).mockResolvedValue([openRoute()]);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const tree = () => (
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <DeliveryMapPage />
        </MemoryRouter>
      </QueryClientProvider>
    );
    const { rerender } = render(tree());
    await screen.findByText("Aguardando motoboy", {}, { timeout: 3000 });

    // A API cancelou, tirou o pedido da rota aberta e apagou a rota vazia.
    ordersState.status = "CANCELLED";
    ordersState.courierTransactionId = null;
    vi.mocked(couriersService.getRoutes).mockResolvedValue([]);
    rerender(tree());
    await client.invalidateQueries({ queryKey: ["courier-route"] });

    await waitFor(() => expect(screen.queryByText("Aguardando motoboy")).toBeNull());
    expect(screen.queryByText("Cliente Teste")).toBeNull();
  });
});

describe("DeliveryMapPage — modal Enviar Rota para Motoboy", () => {
  beforeEach(() => {
    // Pedido livre (fora de rota salva) para montar uma rota nova
    ordersState.status = "PENDING";
    ordersState.courierTransactionId = null;
    vi.mocked(couriersService.getRoutes).mockResolvedValue([]);
    testWindow.__googleMapsLoaded = true;
    testWindow.google = {
      maps: {
        SymbolPath: { CIRCLE: 0 },
        Size: class {},
        Point: class {},
        TravelMode: { DRIVING: "DRIVING" },
        DirectionsStatus: { OK: "OK" },
        DirectionsService: class {
          route(_req: unknown, cb: (r: unknown, s: string) => void) {
            cb({ routes: [{ waypoint_order: [] }] }, "OK");
          }
        },
        Geocoder: class {
          geocode(_req: unknown, cb: (r: unknown, s: string) => void) {
            cb([{ geometry: { location: { lat: () => -20.5, lng: () => -54.6 }, location_type: "ROOFTOP" }, place_id: "p1" }], "OK");
          }
        },
      },
    };
  });

  afterEach(() => {
    delete testWindow.google;
    delete testWindow.__googleMapsLoaded;
  });

  const openSendModal = async () => {
    renderPage();
    const create = await screen.findByRole("button", { name: /Criar Rota 1/ }, { timeout: 3000 });
    await waitFor(() => expect(create).not.toBeDisabled());
    fireEvent.click(create);
    fireEvent.click(await screen.findByRole("button", { name: /^Enviar$/ }));
    return screen.findByRole("dialog");
  };

  it("sem motoboy: valor em cima e um botão só, o de compartilhar rota", async () => {
    vi.mocked(couriersService.getCouriers).mockResolvedValue([]);
    const dialog = await openSendModal();

    const text = dialog.textContent || "";
    expect(text.indexOf("Valor da Entrega")).toBeLessThan(text.indexOf("Selecione o Motoboy"));
    expect(dialog.querySelector('input[inputmode="decimal"]')?.getAttribute("type")).toBe("text");
    expect(screen.getByRole("button", { name: /^Compartilhar rota$/ })).toBeTruthy();
    expect(dialog.textContent).toContain("Sem motoboy");
    expect(screen.queryByRole("button", { name: /Enviar Rota e Registrar Taxa/ })).toBeNull();
    expect(screen.queryByText("ou")).toBeNull();
    expect(dialog.textContent).not.toMatch(/grupo/i);
  });

  it("com motoboy selecionado: um botão só, o de enviar rota e registrar taxa", async () => {
    vi.mocked(couriersService.getCouriers).mockResolvedValue([
      { id: "c1", name: "Carlos", phone: "67999990000", isActive: true },
    ] as never);
    await openSendModal();

    await waitFor(() => expect(screen.getByRole("button", { name: /Enviar Rota e Registrar Taxa/ })).toBeTruthy());
    expect(screen.queryByRole("button", { name: /^Compartilhar rota$/ })).toBeNull();
  });
});

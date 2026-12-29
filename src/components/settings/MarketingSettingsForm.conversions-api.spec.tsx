import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MarketingSettingsForm } from "./MarketingSettingsForm";

const mockMutateAsync = vi.fn();
const mockSettingsData = vi.fn();

vi.mock("@/hooks/useSettings", () => ({
  useSettings: () => ({ data: mockSettingsData(), isLoading: false }),
  useUpdateSettings: () => ({ mutateAsync: mockMutateAsync, isPending: false }),
}));
vi.mock("@/services/settings.service", () => ({
  uploadFavicon: vi.fn(),
  uploadSettingsMedia: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }) }));
vi.mock("@/lib/auth", () => ({ isSuperAdmin: () => false }));
vi.mock("@/services/api", () => ({
  apiFetch: vi.fn().mockResolvedValue({ json: async () => ({}) }),
}));

const TOKEN = "EAAT-token-de-exemplo";

const baseSettings = {
  id: "s1",
  storeName: "Loja Teste",
  businessType: "POD",
  bannerUrls: [],
  phone: "67999999999",
  cep: "79000000",
  street: "Rua 1",
  number: "10",
  neighborhood: "Centro",
  city: "Campo Grande",
  state: "MS",
  hideAddress: false,
  pixEnabled: true,
  payOnDeliveryCash: true,
  payOnDeliveryCardDebit: true,
  payOnDeliveryCardCredit: true,
  paymentRules: [],
  pixelId: "968087525680420",
  facebookPixelEnabled: true,
  facebookConversionsToken: TOKEN,
};

const capiSwitch = () => screen.getByRole("switch", { name: /API de Conversões/i });
const save = () => fireEvent.click(screen.getAllByRole("button", { name: /Salvar/i })[0]);
const sent = () => mockMutateAsync.mock.calls[0][0];

describe("MarketingSettingsForm — API de Conversões (Meta)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMutateAsync.mockResolvedValue({});
  });

  it("ligar e salvar envia true junto com o token", async () => {
    mockSettingsData.mockReturnValue({ ...baseSettings, facebookConversionsApiEnabled: false });
    render(<MarketingSettingsForm />);
    fireEvent.click(capiSwitch());
    expect(capiSwitch()).toHaveAttribute("aria-checked", "true");
    save();
    await waitFor(() => expect(mockMutateAsync).toHaveBeenCalled());
    expect(sent()).toEqual(
      expect.objectContaining({ facebookConversionsApiEnabled: true, facebookConversionsToken: TOKEN }),
    );
  });

  it("ao recarregar com o valor salvo, aparece ligado", () => {
    mockSettingsData.mockReturnValue({ ...baseSettings, facebookConversionsApiEnabled: true });
    render(<MarketingSettingsForm />);
    expect(capiSwitch()).toHaveAttribute("aria-checked", "true");
  });

  it("salvar sem mexer mantém o token e o interruptor ligado", async () => {
    mockSettingsData.mockReturnValue({ ...baseSettings, facebookConversionsApiEnabled: true });
    render(<MarketingSettingsForm />);
    save();
    await waitFor(() => expect(mockMutateAsync).toHaveBeenCalled());
    expect(sent()).toEqual(
      expect.objectContaining({ facebookConversionsApiEnabled: true, facebookConversionsToken: TOKEN }),
    );
  });

  it("desligar e salvar envia false", async () => {
    mockSettingsData.mockReturnValue({ ...baseSettings, facebookConversionsApiEnabled: true });
    render(<MarketingSettingsForm />);
    fireEvent.click(capiSwitch());
    save();
    await waitFor(() => expect(mockMutateAsync).toHaveBeenCalled());
    expect(sent()).toEqual(expect.objectContaining({ facebookConversionsApiEnabled: false }));
  });
});

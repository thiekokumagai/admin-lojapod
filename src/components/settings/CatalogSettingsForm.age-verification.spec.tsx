import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { CatalogSettingsForm } from "./CatalogSettingsForm";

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
};

const ageSwitch = () =>
  screen.getByRole("switch", { name: /Loja com produtos para maiores de 18 anos/i });

const save = () => fireEvent.click(screen.getAllByRole("button", { name: /Salvar/i })[0]);

describe("CatalogSettingsForm — loja com produtos para maiores de 18 anos", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMutateAsync.mockResolvedValue({});
  });

  it("vem desligado quando a loja nunca configurou e salva false", async () => {
    mockSettingsData.mockReturnValue(baseSettings);
    render(<CatalogSettingsForm />);
    expect(ageSwitch()).toHaveAttribute("aria-checked", "false");
    save();
    await waitFor(() => expect(mockMutateAsync).toHaveBeenCalled());
    expect(mockMutateAsync.mock.calls[0][0]).toEqual(
      expect.objectContaining({ ageVerificationEnabled: false }),
    );
  });

  it("o admin liga o interruptor e o valor vai para a API", async () => {
    mockSettingsData.mockReturnValue({ ...baseSettings, ageVerificationEnabled: false });
    render(<CatalogSettingsForm />);
    fireEvent.click(ageSwitch());
    expect(ageSwitch()).toHaveAttribute("aria-checked", "true");
    save();
    await waitFor(() => expect(mockMutateAsync).toHaveBeenCalled());
    expect(mockMutateAsync.mock.calls[0][0]).toEqual(
      expect.objectContaining({ ageVerificationEnabled: true }),
    );
  });

  it("mostra ligado quando a loja já salvou ligado", () => {
    mockSettingsData.mockReturnValue({ ...baseSettings, ageVerificationEnabled: true });
    render(<CatalogSettingsForm />);
    expect(ageSwitch()).toHaveAttribute("aria-checked", "true");
  });
});

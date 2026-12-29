import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { StoreInfoSettingsForm } from "./StoreInfoSettingsForm";
import { AppearanceSettingsForm } from "./AppearanceSettingsForm";
import { CatalogSettingsForm } from "./CatalogSettingsForm";
import { MarketingSettingsForm } from "./MarketingSettingsForm";

const mockMutateAsync = vi.fn();
const mockSettingsData = vi.fn();
const mockApiFetch = vi.fn();

vi.mock("@/hooks/useSettings", () => ({
  useSettings: () => ({ data: mockSettingsData(), isLoading: false }),
  useUpdateSettings: () => ({ mutateAsync: mockMutateAsync, isPending: false }),
}));
vi.mock("@/services/settings.service", () => ({ uploadFavicon: vi.fn(), uploadSettingsMedia: vi.fn() }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }) }));
vi.mock("@/lib/auth", () => ({ isSuperAdmin: () => false }));
vi.mock("@/services/api", () => ({ apiFetch: (...args: unknown[]) => mockApiFetch(...args) }));

const settings = {
  id: "s1",
  storeId: "store-1",
  storeName: "Loja Teste",
  businessType: "POD",
  phone: "67988887777",
  instagram: "@loja",
  logoUrl: null,
  whiteLogoUrl: null,
  faviconUrl: null,
  topHeaderText: "Frete grátis",
  bannerUrls: ["b1.png"],
  templateId: "urban",
  primaryColor: "#111111",
  defaultProductSort: "a-z",
  pixelId: "123",
  facebookPixelEnabled: true,
  facebookConversionsApiEnabled: false,
  facebookConversionsToken: "",
  ageVerificationEnabled: true,
  enableExchangePolicy: false,
  exchangePolicy: "",
  searchFilters: [
    { id: "g1", name: " Sabor ", items: [{ id: "i1", label: " Menta " }, { id: "i2", label: "  " }] },
    { id: "g2", name: "Vazio", items: [] },
  ],
};

const STORE_FIELDS = ["storeName", "phone", "instagram"];
const APPEARANCE_FIELDS = [
  "templateId",
  "primaryColor",
  "secondaryColor",
  "priceColor",
  "logoUrl",
  "whiteLogoUrl",
  "faviconUrl",
  "bannerUrls",
];
const CATALOG_FIELDS = [
  "defaultProductSort",
  "trackStockDefault",
  "autoHideOutOfStock",
  "enableStockAlertNotification",
  "showVariationsOnCard",
  "searchFilters",
  "ageVerificationEnabled",
  "enableExchangePolicy",
  "exchangePolicy",
];
const MARKETING_FIELDS = ["facebookPixelEnabled", "pixelId", "facebookConversionsApiEnabled", "facebookConversionsToken"];

const clickSave = () => fireEvent.click(screen.getByRole("button", { name: /^Salvar$/i }));
const sentKeys = () => Object.keys(mockMutateAsync.mock.calls[0][0]).sort();

describe("Configurações — cada seção salva só os próprios campos", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSettingsData.mockReturnValue(settings);
    mockMutateAsync.mockResolvedValue({});
    mockApiFetch.mockResolvedValue({
      json: async () => ({ subdomain: "minhaloja", adminEmail: "admin@loja.com", customDomain: "www.loja.com" }),
    });
  });

  it("Loja: envia nome/telefone/instagram e atualiza a loja sem mexer no domínio próprio", async () => {
    render(<StoreInfoSettingsForm />);
    expect(await screen.findByDisplayValue("minhaloja")).toBeInTheDocument();
    clickSave();
    await waitFor(() => expect(mockMutateAsync).toHaveBeenCalled());
    expect(sentKeys()).toEqual([...STORE_FIELDS].sort());

    const put = mockApiFetch.mock.calls.find((c) => (c[1] as RequestInit | undefined)?.method === "PUT");
    expect(put?.[0]).toBe("/stores/store-1");
    expect(JSON.parse(String((put?.[1] as RequestInit).body))).toEqual({
      title: "Loja Teste",
      subdomain: "minhaloja",
      adminEmail: "admin@loja.com",
    });
  });

  it("Aparência: não envia nome da loja, +18 nem o texto do topo", async () => {
    render(<AppearanceSettingsForm />);
    clickSave();
    await waitFor(() => expect(mockMutateAsync).toHaveBeenCalled());
    expect(sentKeys()).toEqual([...APPEARANCE_FIELDS].sort());
    expect(mockMutateAsync.mock.calls[0][0]).toEqual(
      expect.objectContaining({ templateId: "urban", primaryColor: "#111111", bannerUrls: ["b1.png"] }),
    );
    expect(mockApiFetch).not.toHaveBeenCalled();
  });

  it("Catálogo: envia só catálogo e limpa filtros vazios", async () => {
    render(<CatalogSettingsForm />);
    clickSave();
    await waitFor(() => expect(mockMutateAsync).toHaveBeenCalled());
    expect(sentKeys()).toEqual([...CATALOG_FIELDS].sort());
    expect(mockMutateAsync.mock.calls[0][0].searchFilters).toEqual([
      { id: "g1", name: "Sabor", items: [{ id: "i1", label: "Menta" }] },
    ]);
    expect(mockMutateAsync.mock.calls[0][0].defaultProductSort).toBe("a-z");
  });

  it("Marketing: envia só Pixel e API de Conversões (token vazio vira null)", async () => {
    render(<MarketingSettingsForm />);
    clickSave();
    await waitFor(() => expect(mockMutateAsync).toHaveBeenCalled());
    expect(sentKeys()).toEqual([...MARKETING_FIELDS].sort());
    expect(mockMutateAsync.mock.calls[0][0].facebookConversionsToken).toBeNull();
  });
});

describe("Configurações — barra de salvar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSettingsData.mockReturnValue(settings);
    mockMutateAsync.mockResolvedValue({});
  });

  it("mostra 'Alterações não salvas' após editar, permite descartar e volta a 'Tudo salvo' ao salvar", async () => {
    render(<MarketingSettingsForm />);
    expect(screen.getByText("Tudo salvo")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Identificação do Pixel"), { target: { value: "999" } });
    expect(screen.getByText("Alterações não salvas")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Descartar/i }));
    expect(screen.getByLabelText("Identificação do Pixel")).toHaveValue("123");
    expect(screen.getByText("Tudo salvo")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Identificação do Pixel"), { target: { value: "999" } });
    clickSave();
    await waitFor(() => expect(screen.getByText("Tudo salvo")).toBeInTheDocument());
    expect(mockMutateAsync.mock.calls[0][0].pixelId).toBe("999");
  });

  it("se salvar falhar, continua marcado como não salvo", async () => {
    mockMutateAsync.mockRejectedValueOnce(new Error("falhou"));
    render(<MarketingSettingsForm />);
    fireEvent.change(screen.getByLabelText("Identificação do Pixel"), { target: { value: "999" } });
    clickSave();
    await waitFor(() => expect(mockMutateAsync).toHaveBeenCalled());
    expect(screen.getByText("Alterações não salvas")).toBeInTheDocument();
  });
});

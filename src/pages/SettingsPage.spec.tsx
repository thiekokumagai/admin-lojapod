import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { useState } from "react";
import { useReportUnsaved } from "@/components/settings/UnsavedChanges";
import SettingsPage from "./SettingsPage";

const mockIsStaff = vi.fn();
vi.mock("@/lib/permissions", () => ({ isStaff: () => mockIsStaff() }));

// Declaração de função (içada): as fábricas de vi.mock rodam antes do resto do arquivo.
function stub(name: string) {
  return function StubForm() {
    return <div data-testid={`form-${name}`}>{name}</div>;
  };
}

/** Formulário de teste que pode ficar "sujo", como os reais. */
function DirtyStoreForm() {
  const [dirty, setDirty] = useState(false);
  useReportUnsaved("loja", dirty);
  return (
    <div data-testid="form-loja">
      <button type="button" onClick={() => setDirty(true)}>
        editar loja
      </button>
    </div>
  );
}

vi.mock("@/components/settings/StoreInfoSettingsForm", () => ({ StoreInfoSettingsForm: () => <DirtyStoreForm /> }));
vi.mock("@/components/settings/AppearanceSettingsForm", () => ({ AppearanceSettingsForm: stub("aparencia") }));
vi.mock("@/components/settings/SeasonalThemeSettingsForm", () => ({ SeasonalThemeSettingsForm: stub("sazonal") }));
vi.mock("@/components/settings/CatalogSettingsForm", () => ({ CatalogSettingsForm: stub("catalogo") }));
vi.mock("@/components/settings/MarketingSettingsForm", () => ({ MarketingSettingsForm: stub("marketing") }));
vi.mock("@/components/settings/PaymentGatewaysSettingsForm", () => ({ PaymentGatewaysSettingsForm: stub("gateways") }));
vi.mock("@/components/settings/MercadoPagoSettingsForm", () => ({ MercadoPagoSettingsForm: stub("mercadopago") }));
vi.mock("@/components/settings/PaymentSettingsForm", () => ({ PaymentSettingsForm: stub("pagamento") }));
vi.mock("@/components/settings/PaymentRulesSettingsForm", () => ({ PaymentRulesSettingsForm: stub("regras") }));
vi.mock("@/components/settings/DeliverySettingsForm", () => ({ DeliverySettingsForm: stub("entrega") }));
vi.mock("@/components/settings/UberDirectSettingsForm", () => ({ UberDirectSettingsForm: stub("uber") }));
vi.mock("@/components/settings/BusinessHoursSettingsForm", () => ({ BusinessHoursSettingsForm: stub("horarios") }));
vi.mock("@/pages/DomainPage", () => ({ default: stub("dominio") }));

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{location.pathname + location.search}</div>;
}

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route
          path="/configuracoes"
          element={
            <>
              <SettingsPage />
              <LocationProbe />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

const nav = () => within(screen.getByRole("navigation", { name: /Seções das configurações/i }));
const sectionTitle = () => document.getElementById("settings-section-title") as HTMLElement;

describe("SettingsPage — menu por assunto", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsStaff.mockReturnValue(false);
  });

  it("mostra as 9 seções no menu", () => {
    renderAt("/configuracoes");
    const labels = nav()
      .getAllByRole("link")
      .map((a) => a.textContent);
    expect(labels.map((l) => l?.match(/^(Loja|Aparência|Tema sazonal|Catálogo|Pagamentos|Entrega|Horários|Marketing|Domínio)/)?.[0])).toEqual([
      "Loja",
      "Aparência",
      "Tema sazonal",
      "Catálogo",
      "Pagamentos",
      "Entrega",
      "Horários",
      "Marketing",
      "Domínio",
    ]);
  });

  it("link antigo /configuracoes abre Loja", () => {
    renderAt("/configuracoes");
    expect(sectionTitle()).toHaveTextContent("Loja");
    expect(screen.getByTestId("form-loja")).toBeInTheDocument();
  });

  it("?secao=pagamentos abre Pagamentos direto (recarregar fica na mesma seção)", () => {
    renderAt("/configuracoes?secao=pagamentos");
    expect(sectionTitle()).toHaveTextContent("Pagamentos");
    expect(screen.getByTestId("form-gateways")).toBeInTheDocument();
    expect(screen.getByTestId("form-mercadopago")).toBeInTheDocument();
    expect(screen.getByTestId("form-pagamento")).toBeInTheDocument();
    expect(screen.getByTestId("form-regras")).toBeInTheDocument();
    expect(screen.queryByTestId("form-loja")).not.toBeInTheDocument();
  });

  it("seção inválida cai em Loja", () => {
    renderAt("/configuracoes?secao=xyz");
    expect(sectionTitle()).toHaveTextContent("Loja");
  });

  it("Entrega reúne frete e Uber Direct; Tema sazonal tem seção própria", () => {
    renderAt("/configuracoes?secao=entrega");
    expect(screen.getByTestId("form-entrega")).toBeInTheDocument();
    expect(screen.getByTestId("form-uber")).toBeInTheDocument();
    fireEvent.click(nav().getByRole("link", { name: /Aparência/ }));
    expect(screen.getByTestId("form-aparencia")).toBeInTheDocument();
    expect(screen.queryByTestId("form-sazonal")).not.toBeInTheDocument();
    fireEvent.click(nav().getByRole("link", { name: /Tema sazonal/ }));
    expect(screen.getByTestId("form-sazonal")).toBeInTheDocument();
    expect(screen.queryByTestId("form-aparencia")).not.toBeInTheDocument();
  });

  it("funcionário (staff) não vê gateways nem Mercado Pago", () => {
    mockIsStaff.mockReturnValue(true);
    renderAt("/configuracoes?secao=pagamentos");
    expect(screen.queryByTestId("form-gateways")).not.toBeInTheDocument();
    expect(screen.queryByTestId("form-mercadopago")).not.toBeInTheDocument();
    expect(screen.getByTestId("form-pagamento")).toBeInTheDocument();
    expect(screen.getByTestId("form-regras")).toBeInTheDocument();
  });

  it("clicar no menu troca a seção e grava ?secao= no endereço", () => {
    renderAt("/configuracoes");
    fireEvent.click(nav().getByRole("link", { name: /Marketing/ }));
    expect(sectionTitle()).toHaveTextContent("Marketing");
    expect(screen.getByTestId("location")).toHaveTextContent("/configuracoes?secao=marketing");
  });

  it("com alteração não salva, trocar de seção pede confirmação", () => {
    renderAt("/configuracoes?secao=loja");
    fireEvent.click(screen.getByRole("button", { name: "editar loja" }));

    fireEvent.click(nav().getByRole("link", { name: /Horários/ }));
    expect(screen.getByRole("alertdialog")).toHaveTextContent(/alterações não salvas/i);
    expect(sectionTitle()).toHaveTextContent("Loja");

    fireEvent.click(screen.getByRole("button", { name: "Continuar editando" }));
    expect(sectionTitle()).toHaveTextContent("Loja");
    expect(screen.getByTestId("location")).toHaveTextContent("/configuracoes?secao=loja");

    fireEvent.click(nav().getByRole("link", { name: /Horários/ }));
    fireEvent.click(screen.getByRole("button", { name: "Sair sem salvar" }));
    expect(sectionTitle()).toHaveTextContent("Horários");
    expect(screen.getByTestId("location")).toHaveTextContent("/configuracoes?secao=horarios");
  });

  it("sem alteração pendente, troca de seção sem perguntar", () => {
    renderAt("/configuracoes?secao=loja");
    fireEvent.click(nav().getByRole("link", { name: /Domínio/ }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByTestId("form-dominio")).toBeInTheDocument();
  });
});

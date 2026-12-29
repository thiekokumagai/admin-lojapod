import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  FormSection,
  ListPage,
  OrderStatusBadge,
  PageHeader,
  PaymentStatusBadge,
  useConfirm,
  type ConfirmOptions,
} from "@/components/page";

const empty = { title: "Nenhum cupom ainda" };

describe("PageHeader", () => {
  it("mostra um único h1, a descrição e a ação principal", () => {
    render(
      <MemoryRouter>
        <PageHeader title="Cupons" description="Descontos da loja" primaryAction={<Button>Novo cupom</Button>} />
      </MemoryRouter>,
    );
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: "Cupons" })).toBeInTheDocument();
    expect(screen.getByText("Descontos da loja")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Novo cupom" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mais opções" })).not.toBeInTheDocument();
  });

  it("tem link de voltar com nome acessível", () => {
    render(
      <MemoryRouter>
        <PageHeader title="Cliente" backTo="/clientes" />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "Voltar" })).toHaveAttribute("href", "/clientes");
  });

  it("abre o menu Mais opções e chama a ação escolhida", async () => {
    const onExport = vi.fn();
    render(
      <MemoryRouter>
        <PageHeader title="Cupons" moreActions={[{ label: "Exportar", onSelect: onExport }]} />
      </MemoryRouter>,
    );
    // Teclado: Enter no gatilho abre o menu (Radix), como para quem navega com Tab.
    fireEvent.keyDown(screen.getByRole("button", { name: "Mais opções" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Exportar" }));
    expect(onExport).toHaveBeenCalledTimes(1);
  });
});

describe("ListPage", () => {
  const base = { isLoading: false, isEmpty: false, empty, children: <p>conteúdo</p> };

  it("carregando: mostra o esqueleto e esconde o conteúdo", () => {
    render(<ListPage {...base} isLoading />);
    expect(screen.getByRole("status", { name: "Carregando lista" })).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByText("conteúdo")).not.toBeInTheDocument();
  });

  it("erro: avisa e o Tentar de novo chama onRetry", () => {
    const onRetry = vi.fn();
    render(<ListPage {...base} isError error={new Error("Sem conexão")} onRetry={onRetry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível carregar.");
    expect(screen.getByRole("alert")).toHaveTextContent("Sem conexão");
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("vazio: mostra o aviso de lista vazia", () => {
    render(<ListPage {...base} isEmpty />);
    expect(screen.getByText("Nenhum cupom ainda")).toBeInTheDocument();
    expect(screen.queryByText("conteúdo")).not.toBeInTheDocument();
  });

  it("com dados: mostra o conteúdo e os filtros", () => {
    render(<ListPage {...base} filters={<input aria-label="Buscar" />} />);
    expect(screen.getByText("conteúdo")).toBeInTheDocument();
    expect(screen.getByRole("search")).toContainElement(screen.getByLabelText("Buscar"));
  });

  it("carregando vence erro e vazio", () => {
    render(<ListPage {...base} isLoading isError isEmpty />);
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("FormSection", () => {
  it("Enter no campo envia e o botão mostra Salvando durante o envio", () => {
    const onSubmit = vi.fn();
    const { rerender } = render(
      <FormSection title="Loja" onSubmit={onSubmit}>
        <input aria-label="Nome" />
      </FormSection>,
    );
    expect(screen.getByRole("form", { name: "Loja" })).toBeInTheDocument();
    fireEvent.submit(screen.getByLabelText("Nome"));
    expect(onSubmit).toHaveBeenCalledTimes(1);

    rerender(
      <FormSection title="Loja" onSubmit={onSubmit} isSaving>
        <input aria-label="Nome" />
      </FormSection>,
    );
    expect(screen.getByRole("button", { name: "Salvando..." })).toBeDisabled();
    fireEvent.submit(screen.getByLabelText("Nome"));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("sem onSubmit é só uma seção, sem botão Salvar", () => {
    render(
      <FormSection title="Dados">
        <p>campos</p>
      </FormSection>,
    );
    expect(screen.getByRole("region", { name: "Dados" })).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

function ConfirmHarness({ options, onResult }: { options: ConfirmOptions; onResult: (v: boolean) => void }) {
  const { confirm, confirmDialog } = useConfirm();
  return (
    <>
      <button onClick={async () => onResult(await confirm(options))}>Excluir</button>
      {confirmDialog}
    </>
  );
}

describe("useConfirm / ConfirmDialog", () => {
  const options: ConfirmOptions = { title: "Excluir cupom?", confirmLabel: "Excluir de vez", destructive: true };

  it("confirmar resolve true", async () => {
    const onResult = vi.fn();
    render(<ConfirmHarness options={options} onResult={onResult} />);
    fireEvent.click(screen.getByRole("button", { name: "Excluir" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Excluir cupom?" });
    expect(screen.getByRole("button", { name: "Cancelar" })).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Excluir de vez" }));
    await waitFor(() => expect(onResult).toHaveBeenCalledWith(true));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
  });

  it("Esc cancela e resolve false", async () => {
    const onResult = vi.fn();
    render(<ConfirmHarness options={options} onResult={onResult} />);
    fireEvent.click(screen.getByRole("button", { name: "Excluir" }));
    await screen.findByRole("alertdialog");
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    await waitFor(() => expect(onResult).toHaveBeenCalledWith(false));
    expect(onResult).toHaveBeenCalledTimes(1);
  });
});

describe("StatusBadge", () => {
  it("usa os nomes padrão de pedido e pagamento", () => {
    render(
      <>
        <OrderStatusBadge status="CONFIRMED" />
        <PaymentStatusBadge status="PENDING" />
      </>,
    );
    expect(screen.getByText("Separado")).toBeInTheDocument();
    expect(screen.getByText("Não pago")).toBeInTheDocument();
  });
});

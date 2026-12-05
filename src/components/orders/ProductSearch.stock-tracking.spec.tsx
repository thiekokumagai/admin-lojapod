import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ProductSearch } from "./ProductSearch";

vi.mock("@/hooks/useProducts", () => ({
  useProducts: () => ({
    isLoading: false,
    data: {
      products: [
        { id: "p-pao", title: "Pão francês", price: 1, status: "active", totalStock: 0, stockTracked: false, images: [] },
        { id: "p-zero", title: "Refri esgotado", price: 6, status: "active", totalStock: 0, stockTracked: true, images: [] },
        { id: "p-off", title: "Pão de queijo", price: 3, status: "inactive", totalStock: 0, stockTracked: false, images: [] },
      ],
    },
  }),
}));
vi.mock("@/services/combo.service", () => ({ comboService: { list: vi.fn().mockResolvedValue([]) } }));

describe("ProductSearch — produto sem controle de estoque", () => {
  it("vende com estoque zero; esgotado com controle e produto desativado continuam fora", async () => {
    vi.useFakeTimers();
    const onSelect = vi.fn();
    render(<ProductSearch onSelectProduct={onSelect} />);
    fireEvent.change(screen.getByPlaceholderText(/Buscar produto/), { target: { value: "p" } });
    await act(async () => {
      vi.advanceTimersByTime(350);
    });
    vi.useRealTimers();

    expect(screen.getByText("Pão francês")).toBeInTheDocument();
    expect(screen.getByText("Sem controle de estoque")).toBeInTheDocument();
    expect(screen.queryByText("Refri esgotado")).not.toBeInTheDocument();
    // Desativado à mão ("acabou") não aparece, mesmo sem controle de estoque
    expect(screen.queryByText("Pão de queijo")).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("Pão francês"));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "p-pao", stockTracked: false }));
  });
});

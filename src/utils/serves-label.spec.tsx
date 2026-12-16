import { fireEvent, render, screen } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";
import { servesInputFromProduct, splitServesInput } from "@/utils/serves-label";
import { ProductDetailsForm, type ProductDetailsFormValues } from "@/components/products/ProductDetailsForm";

vi.mock("@/components/ui/richtexteditor", () => ({ RichTextEditor: () => <div /> }));

describe("splitServesInput (salvar)", () => {
  it("faixa e 'até N' vão como texto e limpam o número", () => {
    expect(splitServesInput("6 a 8")).toEqual({ servesLabel: "6 a 8", servesCount: null });
    expect(splitServesInput("  até   12 ")).toEqual({ servesLabel: "até 12", servesCount: null });
  });

  it("número único continua em servesCount (como os produtos antigos)", () => {
    expect(splitServesInput("8")).toEqual({ servesLabel: null, servesCount: 8 });
    expect(splitServesInput("0")).toEqual({ servesLabel: "0", servesCount: null });
  });

  it("vazio limpa os dois", () => {
    expect(splitServesInput("")).toEqual({ servesLabel: null, servesCount: null });
    expect(splitServesInput(null)).toEqual({ servesLabel: null, servesCount: null });
  });
});

describe("servesInputFromProduct (abrir o produto)", () => {
  it("mostra o texto salvo; produto antigo mostra o número; nada mostra vazio", () => {
    expect(servesInputFromProduct({ servesLabel: "6 a 8", servesCount: null })).toBe("6 a 8");
    expect(servesInputFromProduct({ servesCount: 4 })).toBe("4");
    expect(servesInputFromProduct({})).toBe("");
  });
});

let lastValues: ProductDetailsFormValues | null = null;
function Harness({ initial }: { initial: string | null }) {
  const form = useForm<ProductDetailsFormValues>({
    defaultValues: { title: "", categoryId: "", servesLabel: initial, tareWeightGrams: null },
  });
  lastValues = form.watch();
  return <ProductDetailsForm form={form} categories={[]} showServesCount />;
}

describe("ProductDetailsForm — 'Serve quantas pessoas' em texto livre", () => {
  it("aceita '6 a 8' sem virar 68", () => {
    render(<Harness initial={null} />);
    const input = screen.getByPlaceholderText("Ex: 6 a 8, até 12");
    expect(input).toHaveAttribute("type", "text");
    fireEvent.change(input, { target: { value: "6 a 8" } });
    expect(lastValues?.servesLabel).toBe("6 a 8");
  });

  it("abre com o valor salvo e pode ficar vazio", () => {
    render(<Harness initial="até 12" />);
    const input = screen.getByPlaceholderText("Ex: 6 a 8, até 12");
    expect(input).toHaveValue("até 12");
    fireEvent.change(input, { target: { value: "" } });
    expect(splitServesInput(lastValues?.servesLabel)).toEqual({ servesLabel: null, servesCount: null });
  });
});

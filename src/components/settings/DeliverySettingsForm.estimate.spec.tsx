import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DeliverySettingsForm } from "./DeliverySettingsForm";
import { toast } from "sonner";

const mutateAsync = vi.fn();
const state = vi.hoisted(() => ({ settings: {} as Record<string, unknown> }));

vi.mock("@/hooks/useSettings", () => ({
  useSettings: () => ({ data: state.settings, isLoading: false }),
  useUpdateSettings: () => ({ mutateAsync, isPending: false }),
}));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }) }));
vi.mock("@/components/settings/StoreAddressesManager", () => ({ StoreAddressesManager: () => null }));

const RANGES = [{ id: "a", distancia: 5, valor: 8 }];
const minInput = () => screen.getByLabelText("Prazo mínimo em minutos") as HTMLInputElement;
const maxInput = () => screen.getByLabelText("Prazo máximo em minutos") as HTMLInputElement;
const save = () => fireEvent.click(screen.getAllByText("Salvar Configurações")[0]);
const savedRanges = () => mutateAsync.mock.calls[0][0].deliveryRanges;

describe("DeliverySettingsForm: prazo de entrega", () => {
  beforeEach(() => {
    mutateAsync.mockReset().mockResolvedValue({});
    vi.mocked(toast.error).mockReset();
    state.settings = {
      deliveryType: "DISTANCE",
      deliveryRanges: { ranges: RANGES, allowAboveMax: true, maxDeliveryKm: 12, extra: "mantém" },
    };
  });

  it("loja sem configuração começa em Somar 15 a 25, com a prévia de hoje", () => {
    render(<DeliverySettingsForm />);
    expect(screen.getByRole("button", { name: /Somar ao tempo de rota/ }).getAttribute("aria-pressed")).toBe("true");
    expect(minInput().value).toBe("15");
    expect(maxInput().value).toBe("25");
    expect(screen.getByTestId("delivery-estimate-preview").textContent).toContain("30 a 40 minutos");
  });

  it("Fixar só com o máximo salva FIXED sem apagar faixas, raio e outras chaves", async () => {
    render(<DeliverySettingsForm />);
    fireEvent.click(screen.getByRole("button", { name: /Fixar/ }));
    fireEvent.change(minInput(), { target: { value: "" } });
    fireEvent.change(maxInput(), { target: { value: "60" } });
    expect(screen.getByTestId("delivery-estimate-preview").textContent).toContain("até 60 minutos");

    save();
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    expect(savedRanges()).toEqual({
      ranges: RANGES,
      allowAboveMax: true,
      maxDeliveryKm: 12,
      extra: "mantém",
      estimate: { mode: "FIXED", min: null, max: 60 },
    });
  });

  it("carrega o prazo salvo", () => {
    state.settings = { deliveryRanges: { ranges: [], estimate: { mode: "FIXED", min: 50, max: 60 } } };
    render(<DeliverySettingsForm />);
    expect(screen.getByRole("button", { name: /Fixar/ }).getAttribute("aria-pressed")).toBe("true");
    expect(minInput().value).toBe("50");
    expect(maxInput().value).toBe("60");
    expect(screen.getByTestId("delivery-estimate-preview").textContent).toContain("50 a 60 minutos");
  });

  it("não salva quando o segundo valor é menor que o primeiro", async () => {
    render(<DeliverySettingsForm />);
    fireEvent.change(minInput(), { target: { value: "30" } });
    fireEvent.change(maxInput(), { target: { value: "20" } });
    expect(screen.getByText("O segundo valor precisa ser maior ou igual ao primeiro.")).toBeInTheDocument();

    save();
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("não salva acima de 240 minutos", async () => {
    render(<DeliverySettingsForm />);
    fireEvent.change(maxInput(), { target: { value: "300" } });
    save();
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(mutateAsync).not.toHaveBeenCalled();
  });
  it("Tempo do Google Maps: esconde os campos, mostra a prévia e salva só o modo", async () => {
    render(<DeliverySettingsForm />);
    fireEvent.click(screen.getByRole("button", { name: /Tempo do Google Maps/ }));
    expect(screen.queryByLabelText("Prazo mínimo em minutos")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Prazo máximo em minutos")).not.toBeInTheDocument();
    expect(screen.getByTestId("delivery-estimate-preview").textContent).toContain("12 minutos");

    save();
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    expect(savedRanges()).toEqual({
      ranges: RANGES,
      allowAboveMax: true,
      maxDeliveryKm: 12,
      extra: "mantém",
      estimate: { mode: "GOOGLE" },
    });
  });

  it("carrega o modo Google salvo e, ao voltar para Somar, os campos vêm com 15 a 25", () => {
    state.settings = { deliveryRanges: { ranges: [], estimate: { mode: "GOOGLE" } } };
    render(<DeliverySettingsForm />);
    expect(screen.getByRole("button", { name: /Tempo do Google Maps/ }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: /Somar ao tempo de rota/ }));
    expect(minInput().value).toBe("15");
    expect(maxInput().value).toBe("25");
  });
});

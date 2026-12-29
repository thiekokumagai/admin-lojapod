import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SeasonalThemeSettingsForm } from "./SeasonalThemeSettingsForm";
import {
  dateInputToIso,
  isoToDateInput,
  isSeasonalThemeLive,
  defaultSeasonalTheme,
  openingEffectOptionsFor,
  suggestedPeriodDates,
} from "@/seasonal/seasonal-themes";

const mutateAsync = vi.fn();
const state = vi.hoisted(() => ({ settings: {} as Record<string, unknown> }));

vi.mock("@/hooks/useSettings", () => ({
  useSettings: () => ({ data: state.settings, isLoading: false }),
  useUpdateSettings: () => ({ mutateAsync, isPending: false }),
}));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }) }));
vi.mock("@/utils/image-url", () => ({ buildImageUrl: (p: string) => p }));
// O DatePicker das outras telas abre um calendário (popover); no teste basta a mesma interface "AAAA-MM-DD"
vi.mock("@/components/ui/date-picker", () => ({
  DatePicker: ({ id, value, onChange }: { id?: string; value: string; onChange: (v: string) => void }) => (
    <input id={id} value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));
describe("datas do tema sazonal", () => {
  it("campo de data <-> instante: início no começo do dia, fim no fim do dia (fuso do navegador)", () => {
    const start = dateInputToIso("2026-12-01", "start")!;
    const end = dateInputToIso("2026-12-25", "end")!;
    expect(isoToDateInput(start)).toBe("2026-12-01");
    expect(isoToDateInput(end)).toBe("2026-12-25");
    expect(new Date(start).getHours()).toBe(0);
    expect(new Date(end).getHours()).toBe(23);
    expect(dateInputToIso("", "start")).toBeNull();
  });

  it("isSeasonalThemeLive segue ligado + datas", () => {
    const base = { ...defaultSeasonalTheme(), enabled: true, startsAt: "2026-12-01T03:00:00Z", endsAt: "2026-12-26T02:59:59Z" };
    expect(isSeasonalThemeLive(base, new Date("2026-12-10T12:00:00Z"))).toBe(true);
    expect(isSeasonalThemeLive(base, new Date("2026-12-27T12:00:00Z"))).toBe(false);
    expect(isSeasonalThemeLive({ ...base, enabled: false }, new Date("2026-12-10T12:00:00Z"))).toBe(false);
  });
});

describe("SeasonalThemeSettingsForm", () => {
  beforeEach(() => {
    mutateAsync.mockReset().mockResolvedValue({});
    state.settings = { logoUrl: "settings/logo.png", seasonalTheme: null };
  });

  it("sem tema salvo: começa desligado, com gorro M à direita na prévia", () => {
    render(<SeasonalThemeSettingsForm />);
    expect(screen.getByTestId("seasonal-status").textContent).toBe("Desligado");
    const hat = screen.getByTestId("seasonal-preview-hat");
    expect(hat.getAttribute("data-corner")).toBe("right");
    expect(hat.getAttribute("data-size")).toBe("md");
  });

  it("prévia ao vivo: canto, tamanho e faixa mudam na hora", () => {
    render(<SeasonalThemeSettingsForm />);
    fireEvent.click(screen.getByRole("button", { name: "Esquerda" }));
    fireEvent.click(screen.getByRole("button", { name: "G" }));
    fireEvent.change(screen.getByLabelText(/Faixa no topo/), { target: { value: "🎄 Feliz Natal!" } });

    const hat = screen.getByTestId("seasonal-preview-hat");
    expect(hat.getAttribute("data-corner")).toBe("left");
    expect(hat.getAttribute("data-size")).toBe("lg");
    expect(screen.getByTestId("seasonal-preview-banner").textContent).toBe("🎄 Feliz Natal!");
  });

  it("salva só o tema sazonal, com datas em ISO e o texto aparado", async () => {
    render(<SeasonalThemeSettingsForm />);
    fireEvent.click(screen.getByLabelText("Ativar na loja"));
    fireEvent.change(screen.getByLabelText("Começa em"), { target: { value: "2026-12-01" } });
    fireEvent.change(screen.getByLabelText("Termina em"), { target: { value: "2026-12-25" } });
    fireEvent.change(screen.getByLabelText(/Faixa no topo/), { target: { value: "  Boas festas  " } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar tema sazonal" }));

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    const payload = mutateAsync.mock.calls[0][0];
    expect(Object.keys(payload)).toEqual(["seasonalTheme"]);
    expect(payload.seasonalTheme).toMatchObject({
      themeId: "christmas",
      enabled: true,
      startsAt: dateInputToIso("2026-12-01", "start"),
      endsAt: dateInputToIso("2026-12-25", "end"),
      decorations: { logoHat: true, hatCorner: "right", hatSize: "md", bannerText: "Boas festas" },
    });
  });

  it("fim antes do início: avisa e não deixa salvar", () => {
    render(<SeasonalThemeSettingsForm />);
    fireEvent.change(screen.getByLabelText("Começa em"), { target: { value: "2026-12-25" } });
    fireEvent.change(screen.getByLabelText("Termina em"), { target: { value: "2026-12-01" } });
    expect(screen.getByText("A data de fim é anterior à de início.")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Salvar tema sazonal" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("carrega o tema salvo e mostra que está aparecendo na loja", () => {
    state.settings = {
      logoUrl: null,
      seasonalTheme: {
        themeId: "christmas",
        enabled: true,
        startsAt: null,
        endsAt: null,
        decorations: { logoHat: false, hatCorner: "left", hatSize: "sm", bannerText: "Oi" },
      },
    };
    render(<SeasonalThemeSettingsForm />);
    expect(screen.getByTestId("seasonal-status").textContent).toBe("Aparecendo na loja");
    expect(screen.queryByTestId("seasonal-preview-hat")).toBeNull();
    expect((screen.getByLabelText(/Faixa no topo/) as HTMLInputElement).value).toBe("Oi");
  });

  it("limpar datas volta o tema a valer sem período", () => {
    render(<SeasonalThemeSettingsForm />);
    fireEvent.change(screen.getByLabelText("Começa em"), { target: { value: "2026-12-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Limpar datas" }));
    expect((screen.getByLabelText("Começa em") as HTMLInputElement).value).toBe("");
    expect(screen.queryByRole("button", { name: "Limpar datas" })).toBeNull();
  });

  it("neve e pisca-pisca: começam desligados, aparecem na prévia ao ligar e vão no salvamento", async () => {
    render(<SeasonalThemeSettingsForm />);
    expect(screen.queryByTestId("seasonal-snow")).toBeNull();
    expect(screen.queryByTestId("seasonal-lights")).toBeNull();

    fireEvent.click(screen.getByLabelText("Neve caindo"));
    fireEvent.click(screen.getByLabelText("Pisca-pisca"));
    expect(screen.getByTestId("seasonal-snow").className).toContain("ssn-contained");
    expect(screen.getByTestId("seasonal-lights")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Salvar tema sazonal" }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    expect(mutateAsync.mock.calls[0][0].seasonalTheme.decorations).toMatchObject({ snow: true, lights: true });
  });

  describe("Ano Novo", () => {
    const newYear = {
      logoUrl: null,
      seasonalTheme: {
        themeId: "newYear",
        enabled: true,
        startsAt: null,
        endsAt: null,
        decorations: {
          logoHat: true,
          hatCorner: "right",
          hatSize: "md",
          bannerText: null,
          openingEffect: "fireworks",
          snow: true,
          lights: true,
        },
      },
    };

    it("usa as taças na logo, o confete e os fogos; sem pisca-pisca (é só do Natal)", async () => {
      state.settings = newYear; // salvo com lights: true
      render(<SeasonalThemeSettingsForm />);
      expect(screen.getByLabelText("Taças de brinde na logo")).toBeTruthy();
      expect(screen.getByLabelText("Confete dourado caindo")).toBeTruthy();
      expect(screen.getByTestId("seasonal-snow").getAttribute("data-kind")).toBe("confetti");
      expect(screen.getByTestId("seasonal-preview-hat").querySelectorAll("ellipse")).toHaveLength(2);
      expect(screen.queryByLabelText("Pisca-pisca")).toBeNull();
      expect(screen.queryByTestId("seasonal-lights")).toBeNull();
      expect(screen.getByLabelText("Efeito ao abrir a loja").textContent).toContain("Fogos de artifício");

      // Ao salvar, o pisca-pisca vai desligado
      fireEvent.click(screen.getByRole("button", { name: "Salvar tema sazonal" }));
      await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
      expect(mutateAsync.mock.calls[0][0].seasonalTheme.decorations.lights).toBe(false);
    });

    it("Ver prévia mostra os fogos com a mensagem do Ano Novo", () => {
      state.settings = newYear;
      render(<SeasonalThemeSettingsForm />);
      fireEvent.click(screen.getByRole("button", { name: "Ver prévia" }));
      expect(screen.getByTestId("fireworks-opening").textContent).toContain("Feliz Ano Novo! 🥂");
    });

    it("período sugerido do Ano Novo vira o ano (26/12 a 01/01)", () => {
      expect(suggestedPeriodDates("newYear", new Date(2026, 11, 4))).toEqual({ start: "2026-12-26", end: "2027-01-01" });
      // Em 01/01 o período que começou em 26/12 do ano anterior ainda vale
      expect(suggestedPeriodDates("newYear", new Date(2027, 0, 1, 10))).toEqual({ start: "2026-12-26", end: "2027-01-01" });
      expect(suggestedPeriodDates("christmas", new Date(2026, 11, 26))).toEqual({ start: "2027-12-01", end: "2027-12-25" });
    });

    it("cada tema oferece o seu efeito de abertura", () => {
      expect(openingEffectOptionsFor("christmas").map((o) => o.value)).toEqual(["none", "giftOpen"]);
      expect(openingEffectOptionsFor("newYear").map((o) => o.value)).toEqual(["none", "fireworks"]);
    });
  });

  describe("Efeito ao abrir a loja", () => {
    const withEffect = (openingEffect?: "none" | "giftOpen") => ({
      logoUrl: null,
      seasonalTheme: {
        themeId: "christmas",
        enabled: true,
        startsAt: null,
        endsAt: null,
        decorations: {
          logoHat: true,
          hatCorner: "right",
          hatSize: "md",
          bannerText: null,
          ...(openingEffect ? { openingEffect } : {}),
        },
      },
    });

    it("tema salvo antes do efeito existir: começa em Nenhum e a prévia fica desligada", () => {
      state.settings = withEffect();
      render(<SeasonalThemeSettingsForm />);
      expect(screen.getByLabelText("Efeito ao abrir a loja").textContent).toContain("Nenhum");
      expect((screen.getByRole("button", { name: "Ver prévia" }) as HTMLButtonElement).disabled).toBe(true);
    });

    it("Presente abrindo: Ver prévia toca o efeito dentro do quadro e salva o efeito", async () => {
      state.settings = withEffect("giftOpen");
      render(<SeasonalThemeSettingsForm />);
      expect(screen.getByLabelText("Efeito ao abrir a loja").textContent).toContain("Presente abrindo");
      expect(screen.queryByTestId("gift-opening")).toBeNull();

      fireEvent.click(screen.getByRole("button", { name: "Ver prévia" }));
      const effect = screen.getByTestId("gift-opening");
      expect(effect.textContent).toContain("Feliz Natal! 🎄");
      expect(effect.className).toContain("sgo-contained");

      fireEvent.click(screen.getByRole("button", { name: "Salvar tema sazonal" }));
      await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
      expect(mutateAsync.mock.calls[0][0].seasonalTheme.decorations.openingEffect).toBe("giftOpen");
    });
  });
});
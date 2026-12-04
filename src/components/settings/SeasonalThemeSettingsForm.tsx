import { useEffect, useMemo, useState } from "react";
import { Sparkles } from "lucide-react";
import { useSettings, useUpdateSettings } from "@/hooks/useSettings";
import { buildImageUrl } from "@/utils/image-url";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/components/ui/use-toast";
import SeasonalHat from "@/seasonal/seasonal-art";
import GiftOpening from "@/seasonal/GiftOpening";
import Fireworks from "@/seasonal/Fireworks";
import SnowLayer from "@/seasonal/SnowLayer";
import LightsStrip from "@/seasonal/LightsStrip";
import {
  GIFT_OPENING_DURATION_MS,
  HAT_SIZE_RATIO,
  SEASONAL_BANNER_MAX_LENGTH,
  SEASONAL_THEMES,
  SEASONAL_THEME_LIST,
  dateInputToIso,
  defaultSeasonalTheme,
  isSeasonalThemeLive,
  isoToDateInput,
  openingEffectOptionsFor,
  suggestedPeriodDates,
  type HatCorner,
  type HatSize,
  type OpeningEffect,
  type SeasonalThemeConfig,
  type SeasonalThemeId,
} from "@/seasonal/seasonal-themes";

const CORNERS: { value: HatCorner; label: string }[] = [
  { value: "left", label: "Esquerda" },
  { value: "right", label: "Direita" },
];
const SIZES: { value: HatSize; label: string }[] = [
  { value: "sm", label: "P" },
  { value: "md", label: "M" },
  { value: "lg", label: "G" },
];

const suggestedDates = (themeId: SeasonalThemeId) => suggestedPeriodDates(themeId);

const formatDay = (value: string) => (value ? value.split("-").reverse().slice(0, 2).join("/") : "");

/** Logo com o gorro/chapéu do tema, igual à loja: no canto de cima, proporcional à altura da logo. */
function LogoHatPreview({
  themeId,
  logoUrl,
  corner,
  size,
  showHat,
}: {
  themeId: SeasonalThemeId;
  logoUrl: string | null;
  corner: HatCorner;
  size: HatSize;
  showHat: boolean;
}) {
  const ratio = HAT_SIZE_RATIO[size];
  const isLeft = corner === "left";
  return (
    <span className="relative inline-flex" data-testid="seasonal-preview-logo">
      {logoUrl ? (
        <img src={buildImageUrl(logoUrl)} alt="Logo da loja" className="h-20 w-auto max-w-[240px] object-contain" />
      ) : (
        <span className="flex h-20 w-20 items-center justify-center rounded-2xl bg-muted text-xs text-muted-foreground">
          Sem logo
        </span>
      )}
      {showHat && (
        <SeasonalHat
          themeId={themeId}
          data-testid="seasonal-preview-hat"
          data-corner={corner}
          data-size={size}
          className="pointer-events-none absolute z-10 drop-shadow-sm"
          style={{
            height: `${ratio * 100}%`,
            width: "auto",
            top: `-${ratio * 42}%`,
            ...(isLeft ? { left: `-${ratio * 18}%` } : { right: `-${ratio * 18}%` }),
            transform: isLeft ? "scaleX(-1) rotate(12deg)" : "rotate(12deg)",
          }}
        />
      )}
    </span>
  );
}

/**
 * "Tema sazonal" (decoração da loja em datas como o Natal): tema, liga/desliga, datas, gorro na logo e
 * faixa do topo, com prévia ao vivo. Salva só o tema (as outras configurações não mudam).
 * Não confundir com o "Tema da loja" (layout).
 */
export function SeasonalThemeSettingsForm() {
  const { data: settings, isLoading } = useSettings({ forceEnable: true });
  const updateSettings = useUpdateSettings();

  const [config, setConfig] = useState<SeasonalThemeConfig>(defaultSeasonalTheme());
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [previewRun, setPreviewRun] = useState(0);

  // "Ver prévia": toca o efeito dentro do quadro da prévia e some sozinho
  useEffect(() => {
    if (!previewRun) return;
    const timer = window.setTimeout(() => setPreviewRun(0), GIFT_OPENING_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [previewRun]);

  useEffect(() => {
    if (!settings) return;
    const defaults = defaultSeasonalTheme();
    const saved = settings.seasonalTheme ?? defaults;
    // Tema salvo antes de existir o efeito de abertura: completa com os padrões
    setConfig({ ...saved, decorations: { ...defaults.decorations, ...saved.decorations } });
    setStartDate(isoToDateInput(saved.startsAt));
    setEndDate(isoToDateInput(saved.endsAt));
  }, [settings]);

  const theme = SEASONAL_THEMES[config.themeId] ?? SEASONAL_THEMES.christmas;
  const d = config.decorations;
  const setDecorations = (patch: Partial<SeasonalThemeConfig["decorations"]>) =>
    setConfig((prev) => ({ ...prev, decorations: { ...prev.decorations, ...patch } }));

  /**
   * Troca o tema. O efeito de abertura acompanha o tema (Natal: presente; Ano Novo: fogos): se havia
   * um efeito ligado, passa para o efeito do novo tema; "Nenhum" continua "Nenhum".
   */
  const changeTheme = (themeId: SeasonalThemeId) =>
    setConfig((prev) => {
      const available = SEASONAL_THEMES[themeId].openingEffects;
      const current = prev.decorations.openingEffect;
      const openingEffect: OpeningEffect =
        current === "none" || (available as OpeningEffect[]).includes(current) ? current : available[0] ?? "none";
      return { ...prev, themeId, decorations: { ...prev.decorations, openingEffect } };
    });

  const dateError = startDate && endDate && endDate < startDate ? "A data de fim é anterior à de início." : null;

  const draft: SeasonalThemeConfig = useMemo(
    () => ({
      ...config,
      startsAt: dateInputToIso(startDate, "start"),
      endsAt: dateInputToIso(endDate, "end"),
      decorations: {
        ...config.decorations,
        bannerText: config.decorations.bannerText?.trim() || null,
        // Pisca-pisca é só do Natal: em outro tema vai desligado
        lights: config.decorations.lights && SEASONAL_THEMES[config.themeId].supportsLights,
      },
    }),
    [config, startDate, endDate],
  );

  const status = !draft.enabled
    ? { label: "Desligado", className: "bg-muted text-muted-foreground" }
    : isSeasonalThemeLive(draft)
      ? { label: "Aparecendo na loja", className: "bg-emerald-100 text-emerald-700" }
      : draft.startsAt && Date.parse(draft.startsAt) > Date.now()
        ? { label: `Agendado para ${formatDay(startDate)}`, className: "bg-amber-100 text-amber-700" }
        : { label: "Período encerrado", className: "bg-muted text-muted-foreground" };

  const applySuggestedPeriod = () => {
    const { start, end } = suggestedDates(config.themeId);
    setStartDate(start);
    setEndDate(end);
  };

  const handleSave = async () => {
    if (dateError) return;
    try {
      await updateSettings.mutateAsync({ seasonalTheme: draft });
      toast({ title: "Tema sazonal salvo!", description: draft.enabled ? `${theme.name}: ${status.label.toLowerCase()}.` : "Tema desligado." });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Erro ao salvar o tema sazonal",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  if (isLoading) return null;

  return (
    <Card data-testid="seasonal-theme-settings">
      <CardContent className="space-y-6 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Sparkles className="h-5 w-5 text-primary" /> Tema sazonal (decoração)
            </h2>
            <p className="text-sm text-muted-foreground">
              Decora a loja em datas especiais (Natal, Ano Novo): enfeite na logo, faixa no topo, efeitos e luzes. Não muda o tema (layout) da loja.
            </p>
          </div>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${status.className}`} data-testid="seasonal-status">
            {status.label}
          </span>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="seasonal-theme">Tema</Label>
                <Select
                  value={config.themeId}
                  onValueChange={(v) => changeTheme(v as SeasonalThemeId)}
                >
                  <SelectTrigger id="seasonal-theme">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SEASONAL_THEME_LIST.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-end justify-between gap-3 rounded-lg border p-3">
                <Label htmlFor="seasonal-enabled" className="cursor-pointer">
                  Ativar na loja
                </Label>
                <Switch
                  id="seasonal-enabled"
                  checked={config.enabled}
                  onCheckedChange={(checked) => setConfig((prev) => ({ ...prev, enabled: checked }))}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label>Período (opcional)</Label>
                <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs" onClick={applySuggestedPeriod}>
                  Usar período sugerido ({formatDay(suggestedDates(config.themeId).start)} a{" "}
                  {formatDay(suggestedDates(config.themeId).end)})
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="seasonal-start" className="text-xs text-muted-foreground">
                    Começa em
                  </Label>
                  <DatePicker id="seasonal-start" value={startDate} onChange={setStartDate} placeholder="Sem data" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="seasonal-end" className="text-xs text-muted-foreground">
                    Termina em
                  </Label>
                  <DatePicker id="seasonal-end" value={endDate} onChange={setEndDate} placeholder="Sem data" />
                </div>
              </div>
              <p className={`text-xs ${dateError ? "text-destructive" : "text-muted-foreground"}`}>
                {dateError ?? "Sem datas, o tema fica no ar enquanto estiver ativado. Com datas, entra e sai sozinho."}
              </p>
              {(startDate || endDate) && (
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto p-0 text-xs text-muted-foreground"
                  onClick={() => {
                    setStartDate("");
                    setEndDate("");
                  }}
                >
                  Limpar datas
                </Button>
              )}
            </div>

            <div className="space-y-3 rounded-lg border p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <Label htmlFor="seasonal-snow" className="cursor-pointer">
                    {theme.particlesLabel}
                  </Label>
                  <p className="text-xs text-muted-foreground">{theme.particlesHint}</p>
                </div>
                <Switch id="seasonal-snow" checked={d.snow} onCheckedChange={(checked) => setDecorations({ snow: checked })} />
              </div>
              {theme.supportsLights && (
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <Label htmlFor="seasonal-lights" className="cursor-pointer">
                      Pisca-pisca
                    </Label>
                    <p className="text-xs text-muted-foreground">Fileira de luzinhas piscando no topo da loja.</p>
                  </div>
                  <Switch id="seasonal-lights" checked={d.lights} onCheckedChange={(checked) => setDecorations({ lights: checked })} />
                </div>
              )}
            </div>

            <div className="space-y-3 rounded-lg border p-3">
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="seasonal-hat" className="cursor-pointer">
                  {theme.hatLabel}
                </Label>
                <Switch id="seasonal-hat" checked={d.logoHat} onCheckedChange={(checked) => setDecorations({ logoHat: checked })} />
              </div>
              {d.logoHat && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <span className="text-xs text-muted-foreground">Canto</span>
                    <div className="flex gap-2" role="group" aria-label="Canto do enfeite da logo">
                      {CORNERS.map((c) => (
                        <Button
                          key={c.value}
                          type="button"
                          size="sm"
                          variant={d.hatCorner === c.value ? "default" : "outline"}
                          aria-pressed={d.hatCorner === c.value}
                          onClick={() => setDecorations({ hatCorner: c.value })}
                        >
                          {c.label}
                        </Button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <span className="text-xs text-muted-foreground">Tamanho</span>
                    <div className="flex gap-2" role="group" aria-label="Tamanho do enfeite da logo">
                      {SIZES.map((s) => (
                        <Button
                          key={s.value}
                          type="button"
                          size="sm"
                          variant={d.hatSize === s.value ? "default" : "outline"}
                          aria-pressed={d.hatSize === s.value}
                          onClick={() => setDecorations({ hatSize: s.value })}
                        >
                          {s.label}
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="seasonal-banner">Faixa no topo da loja (opcional)</Label>
              <Input
                id="seasonal-banner"
                value={d.bannerText ?? ""}
                maxLength={SEASONAL_BANNER_MAX_LENGTH}
                placeholder="Ex.: 🎄 Pedidos até 23/12 chegam antes do Natal"
                onChange={(e) => setDecorations({ bannerText: e.target.value })}
              />
              <div className="flex flex-wrap gap-1.5">
                {theme.suggestedBannerTexts.map((text) => (
                  <button
                    key={text}
                    type="button"
                    onClick={() => setDecorations({ bannerText: text })}
                    className="rounded-full border px-2.5 py-1 text-xs text-muted-foreground hover:bg-muted"
                  >
                    {text}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="seasonal-opening">Efeito ao abrir a loja</Label>
              <div className="flex gap-2">
                <Select
                  value={d.openingEffect}
                  onValueChange={(v) => setDecorations({ openingEffect: v as OpeningEffect })}
                >
                  <SelectTrigger id="seasonal-opening" className="flex-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {openingEffectOptionsFor(config.themeId).map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant="outline"
                  disabled={d.openingEffect === "none"}
                  onClick={() => setPreviewRun((n) => n + 1)}
                >
                  Ver prévia
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Aparece por cima da loja toda vez que ela é aberta, some em ~2 s e não trava a loja. Um toque fecha.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Prévia</Label>
            <div className="relative overflow-hidden rounded-xl border bg-background">
              {d.lights && theme.supportsLights && <LightsStrip bulbs={16} colors={theme.lightColors} />}
              {d.snow && <SnowLayer contained kind={theme.particles} />}
              {d.bannerText?.trim() && (
                <div
                  className="px-4 py-2 text-center text-xs font-semibold"
                  style={{ background: theme.banner.background, color: theme.banner.color }}
                  data-testid="seasonal-preview-banner"
                >
                  {d.bannerText.trim()}
                </div>
              )}
              <div className="flex min-h-[160px] items-center justify-center p-8">
                <LogoHatPreview
                  themeId={config.themeId}
                  logoUrl={settings?.logoUrl ?? null}
                  corner={d.hatCorner}
                  size={d.hatSize}
                  showHat={d.logoHat}
                />
              </div>
              {previewRun > 0 && d.openingEffect === "giftOpen" && (
                <GiftOpening key={previewRun} message={theme.openingMessage} contained />
              )}
              {previewRun > 0 && d.openingEffect === "fireworks" && (
                <Fireworks key={previewRun} message={theme.openingMessage} contained />
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Cada logo tem um formato: ajuste canto e tamanho até o enfeite ficar bem encaixado.
            </p>
          </div>
        </div>

        <div className="flex justify-end">
          <Button type="button" onClick={handleSave} disabled={!!dateError || updateSettings.isPending}>
            {updateSettings.isPending ? "Salvando..." : "Salvar tema sazonal"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default SeasonalThemeSettingsForm;

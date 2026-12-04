/**
 * Catálogo de "Temas sazonais" no admin (decoração da loja em datas como o Natal). Não confundir com o
 * `templateId`, que é o layout da loja. Precisa ter os mesmos ids da API e do front da loja.
 *
 * Temas: Natal e Ano Novo.
 */

export type SeasonalThemeId = "christmas" | "newYear";
export type HatCorner = "left" | "right";
export type HatSize = "sm" | "md" | "lg";

/** Efeito por cima da loja ao abrir o site. */
export type OpeningEffect = "none" | "giftOpen" | "fireworks";

export const OPENING_EFFECT_LABELS: Record<OpeningEffect, string> = {
  none: "Nenhum",
  giftOpen: "Presente abrindo",
  fireworks: "Fogos de artifício",
};

/** Duração dos efeitos de abertura (igual ao CSS), em ms. */
export const GIFT_OPENING_DURATION_MS = 2400;

export interface SeasonalDecorations {
  logoHat: boolean;
  hatCorner: HatCorner;
  hatSize: HatSize;
  bannerText: string | null;
  openingEffect: OpeningEffect;
  /** Partículas caindo por cima da loja (neve no Natal, confete no Ano Novo). */
  snow: boolean;
  /** Pisca-pisca no topo da loja. */
  lights: boolean;
}

/** Como fica salvo nas configurações da loja. Datas em ISO (instante). */
export interface SeasonalThemeConfig {
  themeId: SeasonalThemeId;
  enabled: boolean;
  startsAt: string | null;
  endsAt: string | null;
  decorations: SeasonalDecorations;
}

/** Tipo de partícula que cai: flocos brancos (neve) ou confete dourado/prateado. */
export type ParticleKind = "snow" | "confetti";

export interface SeasonalThemeCatalogEntry {
  id: SeasonalThemeId;
  name: string;
  /** Período sugerido (mês-dia). Fim antes do início = termina no ano seguinte. */
  suggestedPeriod: { startMonthDay: string; endMonthDay: string };
  suggestedBannerTexts: string[];
  banner: { background: string; color: string };
  /** Mensagem do efeito de abertura. */
  openingMessage: string;
  /** Efeitos de abertura que combinam com este tema (além de "Nenhum"). */
  openingEffects: Exclude<OpeningEffect, "none">[];
  /** Nome do enfeite da logo neste tema. */
  hatLabel: string;
  particles: ParticleKind;
  particlesLabel: string;
  particlesHint: string;
  /** Pisca-pisca existe neste tema? (só no Natal) */
  supportsLights: boolean;
  lightColors: string[];
}

export const SEASONAL_THEMES: Record<SeasonalThemeId, SeasonalThemeCatalogEntry> = {
  christmas: {
    id: "christmas",
    name: "Natal",
    suggestedPeriod: { startMonthDay: "12-01", endMonthDay: "12-25" },
    suggestedBannerTexts: [
      "🎄 Feliz Natal! Peça já o seu presente",
      "🎅 Pedidos até 23/12 chegam antes do Natal",
      "🎁 Boas festas! Aproveite nossas ofertas de Natal",
    ],
    banner: { background: "#b91c1c", color: "#ffffff" },
    openingMessage: "Feliz Natal! 🎄",
    openingEffects: ["giftOpen"],
    hatLabel: "Gorro na logo",
    particles: "snow",
    particlesLabel: "Neve caindo",
    particlesHint: "Poucos flocos por cima da loja, sem atrapalhar o clique.",
    supportsLights: true,
    lightColors: ["#ef4444", "#22c55e", "#facc15", "#3b82f6"],
  },
  newYear: {
    id: "newYear",
    name: "Ano Novo",
    suggestedPeriod: { startMonthDay: "12-26", endMonthDay: "01-01" },
    suggestedBannerTexts: [
      "🥂 Feliz Ano Novo! Comece o ano com a gente",
      "🎆 Pedidos até 30/12 chegam antes da virada",
      "✨ Ofertas de Réveillon: aproveite!",
    ],
    banner: { background: "#0f172a", color: "#facc15" },
    openingMessage: "Feliz Ano Novo! 🥂",
    openingEffects: ["fireworks"],
    hatLabel: "Taças de brinde na logo",
    particles: "confetti",
    particlesLabel: "Confete dourado caindo",
    particlesHint: "Confete dourado e prateado por cima da loja, sem atrapalhar o clique.",
    supportsLights: false,
    lightColors: ["#facc15", "#e5e7eb", "#fbbf24", "#cbd5e1"],
  },
};

/** Opções do campo "Efeito ao abrir a loja" para o tema escolhido. */
export const openingEffectOptionsFor = (themeId: SeasonalThemeId) =>
  (["none", ...SEASONAL_THEMES[themeId].openingEffects] as OpeningEffect[]).map((value) => ({
    value,
    label: OPENING_EFFECT_LABELS[value],
  }));

/**
 * Datas ("AAAA-MM-DD") do período sugerido do tema no próximo período que ainda não acabou.
 * Período que vira o ano (26/12 a 01/01) termina no ano seguinte.
 */
export function suggestedPeriodDates(themeId: SeasonalThemeId, now = new Date()) {
  const { startMonthDay, endMonthDay } = SEASONAL_THEMES[themeId].suggestedPeriod;
  const crossesYear = endMonthDay < startMonthDay;
  const build = (year: number) => ({
    start: `${year}-${startMonthDay}`,
    end: `${crossesYear ? year + 1 : year}-${endMonthDay}`,
  });
  // Começa pelo período que pode estar em andamento (o que começou no ano passado e vira o ano)
  for (const year of [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1]) {
    const period = build(year);
    const endIso = dateInputToIso(period.end, "end");
    if (endIso && Date.parse(endIso) >= now.getTime()) return period;
  }
  return build(now.getFullYear() + 1);
}
export const SEASONAL_THEME_LIST = Object.values(SEASONAL_THEMES);

export const HAT_SIZE_RATIO: Record<HatSize, number> = { sm: 0.38, md: 0.52, lg: 0.68 };
export const SEASONAL_BANNER_MAX_LENGTH = 120;

export const defaultSeasonalTheme = (themeId: SeasonalThemeId = "christmas"): SeasonalThemeConfig => ({
  themeId,
  enabled: false,
  startsAt: null,
  endsAt: null,
  decorations: { logoHat: true, hatCorner: "right", hatSize: "md", bannerText: null, openingEffect: "none", snow: false, lights: false },
});

const pad = (n: number) => String(n).padStart(2, "0");

/** ISO salvo -> "AAAA-MM-DD" no fuso do navegador (para o campo de data). */
export function isoToDateInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * "AAAA-MM-DD" do campo -> instante ISO. Início = 00:00 do dia; fim = 23:59:59.999 do dia, no fuso de
 * quem configura (a loja). Vazio = sem data.
 */
export function dateInputToIso(value: string, edge: "start" | "end"): string | null {
  if (!value) return null;
  const [y, m, d] = value.split("-").map(Number);
  if (!y || !m || !d) return null;
  const date =
    edge === "start" ? new Date(y, m - 1, d, 0, 0, 0, 0) : new Date(y, m - 1, d, 23, 59, 59, 999);
  return date.toISOString();
}

/** O tema está aparecendo na loja agora? (mesma regra da API; a API é quem decide de verdade) */
export function isSeasonalThemeLive(config: SeasonalThemeConfig | null | undefined, now = new Date()): boolean {
  if (!config?.enabled) return false;
  const t = now.getTime();
  if (config.startsAt && t < Date.parse(config.startsAt)) return false;
  if (config.endsAt && t > Date.parse(config.endsAt)) return false;
  return true;
}

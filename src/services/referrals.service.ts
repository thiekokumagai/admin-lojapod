import { apiFetch } from "@/services/api";

export type ReferralDiscountType = "FIXED" | "PERCENT";
export type ReferralStatus = "PENDING" | "REWARDED" | "CANCELLED";

export interface ReferralProgram {
  id?: string;
  storeId?: string;
  isActive: boolean;
  referredDiscountType: ReferralDiscountType;
  referredDiscountValue: number;
  referrerRewardValue: number;
  minOrderValue: number;
  maxRewardsPerMonth: number;
  updatedAt?: string;
}

export interface ReferralItem {
  id: string;
  storeId?: string;
  referralCodeId: string;
  referrerPhone: string;
  referredPhone: string;
  orderId: string;
  status: ReferralStatus;
  referredDiscountApplied: number;
  referrerRewardAmount: number;
  rewardedAt?: string | null;
  createdAt: string;
  referralCode?: {
    code: string;
    customerName?: string | null;
    customerPhone: string;
  } | null;
  order?: {
    id: string;
    orderNumber: number;
    customerName: string;
    totalOrder: number;
    status: string;
    paymentStatus: string;
    createdAt: string;
  } | null;
}

export interface ReferralSummary {
  total: number;
  pending: number;
  rewarded: number;
  cancelled: number;
  totalCreditBalance: number;
  totalRewardedAmount: number;
}

export interface ReferralListResponse {
  data: ReferralItem[];
  total: number;
  page: number;
  limit: number;
  summary: ReferralSummary;
}

export interface ReferralCodeItem {
  id: string;
  code: string;
  customerPhone: string;
  customerName?: string | null;
  creditBalance: number;
  totalEarned: number;
  totalUsed: number;
  totalReferrals?: number;
  createdAt: string;
  _count?: {
    referrals: number;
  };
}

/**
 * Converte input mascarado ("1.234,56", "R$ 15,50", "12,5", "10") em número com até 2 casas.
 * Retorna 0 quando vazio ou inválido.
 */
export function parseDecimalInput(raw: string): number {
  const cleaned = String(raw || "")
    .replace(/R\$/gi, "")
    .replace(/%/g, "")
    .replace(/\s/g, "");
  if (!cleaned) return 0;

  const normalized = cleaned.includes(",")
    ? cleaned.replace(/\./g, "").replace(",", ".")
    : cleaned;

  const value = Number.parseFloat(normalized);
  return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) / 100 : 0;
}

export function parseIntegerInput(raw: string): number {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return 0;
  const value = Number.parseInt(digits, 10);
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

/** Formata número da API para exibição mascarada de moeda sem prefixo ("1.234,50"). */
export function formatCurrencyFromNumber(value: number): string {
  const safe = Number.isFinite(value) && value >= 0 ? value : 0;
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

/** Formata número da API para exibição de percentual ("10", "12,5"). */
export function formatPercentFromNumber(value: number): string {
  const safe = Number.isFinite(value) && value >= 0 ? Math.min(100, value) : 0;
  return String(Math.round(safe * 100) / 100).replace(".", ",");
}

/** Mantido para compatibilidade com chamadas existentes. */
export function formatDecimalInput(value: number): string {
  return formatCurrencyFromNumber(value);
}

/**
 * Máscara monetária padrão (centavos -> "0,00" / "1.234,56").
 * Permite apagar o campo e deixá-lo vazio ("") sem travar em "0,00".
 */
export function maskCurrencyInput(raw: string): string {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return "";
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(digits) / 100);
}

/**
 * Máscara de percentual (0 a 100, até 2 casas decimais com vírgula).
 * Permite apagar o campo e deixá-lo vazio ("").
 */
export function maskPercentInput(raw: string): string {
  const cleaned = String(raw || "")
    .replace(".", ",")
    .replace(/[^\d,]/g, "");
  if (!cleaned) return "";

  const parts = cleaned.split(",");
  const intPart = parts[0].replace(/^0+(?=\d)/, "");
  const hasComma = parts.length > 1;
  const decPart = hasComma ? parts.slice(1).join("").slice(0, 2) : "";

  const composed = hasComma ? `${intPart || "0"},${decPart}` : intPart || "0";
  const numeric = Number.parseFloat(composed.replace(",", "."));
  if (Number.isFinite(numeric) && numeric > 100) {
    return "100";
  }
  return composed;
}

/** Máscara de inteiros: somente dígitos, permite campo vazio (""). */
export function maskIntegerInput(raw: string): string {
  return String(raw || "").replace(/\D/g, "");
}

export const referralsService = {
  getProgram: async (): Promise<ReferralProgram> => {
    const res = await apiFetch("/referrals/program");
    if (!res.ok) throw new Error("Erro ao carregar programa Indique e Ganhe");
    return res.json();
  },

  updateProgram: async (
    payload: Omit<ReferralProgram, "id" | "storeId" | "updatedAt">,
  ): Promise<ReferralProgram> => {
    const res = await apiFetch("/referrals/program", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      const msg = Array.isArray(data?.message)
        ? data.message.join(", ")
        : data?.message || "Erro ao salvar configurações";
      throw new Error(msg);
    }
    return res.json();
  },

  listReferrals: async (params?: {
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<ReferralListResponse> => {
    const qs = new URLSearchParams();
    if (params?.status && params.status !== "ALL") qs.set("status", params.status);
    if (params?.search) qs.set("search", params.search);
    if (params?.page) qs.set("page", String(params.page));
    if (params?.limit) qs.set("limit", String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    const res = await apiFetch(`/referrals${suffix}`);
    if (!res.ok) throw new Error("Erro ao carregar indicações");
    return res.json();
  },

  listCodes: async (search?: string): Promise<ReferralCodeItem[]> => {
    const qs = search ? `?search=${encodeURIComponent(search)}` : "";
    const res = await apiFetch(`/referrals/codes${qs}`);
    if (!res.ok) throw new Error("Erro ao carregar códigos de indicação");
    return res.json();
  },

  getOrCreateCustomerCode: async (payload: {
    phone: string;
    customerId?: string;
  }): Promise<{ code: string; customerPhone: string; customerId: string | null }> => {
    const res = await apiFetch("/referrals/codes/for-customer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      const msg = Array.isArray(data?.message)
        ? data.message.join(", ")
        : data?.message || "Erro ao gerar link de indicação";
      throw new Error(msg);
    }
    return res.json();
  },
};

export function buildReferralShareUrl(baseUrl: string, code: string): string {
  const cleanBase = (baseUrl || "").trim().replace(/\/+$/, "");
  if (!cleanBase || cleanBase === "#") return "";
  return `${cleanBase}/?ref=${encodeURIComponent(code)}`;
}

function legacyCopy(text: string): boolean {
  if (typeof document === "undefined" || typeof document.execCommand !== "function") return false;
  const textarea = document.createElement("textarea");
  textarea.value = text;
  // iOS só copia de campos editáveis; fonte 16px evita zoom ao focar
  textarea.contentEditable = "true";
  textarea.readOnly = false;
  textarea.style.position = "fixed";
  textarea.style.top = "0";
  textarea.style.left = "0";
  textarea.style.width = "1px";
  textarea.style.height = "1px";
  textarea.style.padding = "0";
  textarea.style.border = "none";
  textarea.style.outline = "none";
  textarea.style.boxShadow = "none";
  textarea.style.background = "transparent";
  textarea.style.fontSize = "16px";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  const previousFocus = document.activeElement as HTMLElement | null;
  try {
    textarea.focus({ preventScroll: true });
    // seleção via Range é necessária no Safari iOS
    const range = document.createRange();
    range.selectNodeContents(textarea);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    document.body.removeChild(textarea);
    window.getSelection()?.removeAllRanges();
    previousFocus?.focus?.({ preventScroll: true });
  }
}

export async function copyTextWithFallback(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fallback para HTTP / mobile
    }
  }
  return legacyCopy(text);
}

/**
 * Copia um texto que ainda está sendo calculado (ex.: depende de uma chamada à API).
 * Precisa ser chamada de forma síncrona dentro do clique: o Safari (iOS) e alguns
 * Androids só permitem copiar durante o gesto do usuário, que expira após um await.
 * Passar a promessa ao ClipboardItem mantém a permissão do gesto.
 */
export async function copyPendingTextWithFallback(textPromise: Promise<string>): Promise<boolean> {
  const canWriteItem =
    typeof navigator !== "undefined" &&
    typeof navigator.clipboard?.write === "function" &&
    typeof ClipboardItem !== "undefined";

  if (canWriteItem) {
    try {
      const item = new ClipboardItem({
        "text/plain": textPromise.then((t) => new Blob([t], { type: "text/plain" })),
      });
      await navigator.clipboard.write([item]);
      return true;
    } catch {
      // segue para os fallbacks abaixo
    }
  }

  let text: string;
  try {
    text = await textPromise;
  } catch {
    return false;
  }
  return copyTextWithFallback(text);
}

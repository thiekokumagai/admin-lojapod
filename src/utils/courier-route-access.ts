/**
 * Acesso do motoboy à rota pública (link `/rota/:token`), guardado no celular.
 * - Nome e telefone ficam salvos uma vez (como no carrinho da loja) e já vêm preenchidos na próxima rota.
 * - Não há chave por rota: nome e telefone são enviados nas requisições da rota.
 */

const IDENTITY_KEY = "courier-route:identity";

export interface CourierIdentity {
  name: string;
  phone: string;
}

const safeStorage = (): Storage | null => {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
};

export function loadCourierIdentity(): CourierIdentity {
  try {
    const raw = safeStorage()?.getItem(IDENTITY_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return {
      name: typeof parsed?.name === "string" ? parsed.name : "",
      phone: typeof parsed?.phone === "string" ? parsed.phone : "",
    };
  } catch {
    return { name: "", phone: "" };
  }
}

export function saveCourierIdentity(identity: CourierIdentity): void {
  safeStorage()?.setItem(IDENTITY_KEY, JSON.stringify({ name: identity.name.trim(), phone: identity.phone }));
}

export function hasCourierIdentity(identity?: CourierIdentity | null): boolean {
  if (!identity) return false;
  const digits = identity.phone.replace(/\D/g, "");
  return identity.name.trim().length >= 2 && (digits.length === 10 || digits.length === 11 || (digits.length > 11 && digits.startsWith("55")));
}

/**
 * Total dos pedidos já entregues que ainda têm recebimento em aberto (conferidos na loja no acerto).
 */
export function amountToSettle(
  orders: Array<{ id: string; status?: string | null; totalOrder?: number | null; paymentStatus?: string | null }>,
  deliveries: Record<string, { deliveredAt?: string }> | undefined,
): number {
  return orders.reduce((sum, o) => {
    const isDelivered = o.status === "COMPLETED" || !!deliveries?.[o.id];
    if (!isDelivered || o.paymentStatus === "PAID") return sum;
    return sum + (Number(o.totalOrder) || 0);
  }, 0);
}

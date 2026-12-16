/**
 * "Serve quantas pessoas" é texto livre no admin ("6 a 8", "até 12").
 * Número puro de 1 a 99 continua em servesCount (como os produtos antigos);
 * qualquer outro texto vai em servesLabel. Vazio limpa os dois.
 */
export const SERVES_LABEL_MAX_LENGTH = 40;

export function splitServesInput(input?: string | null): {
  servesLabel: string | null;
  servesCount: number | null;
} {
  const text = (input ?? "").replace(/\s+/g, " ").trim();
  if (!text) return { servesLabel: null, servesCount: null };
  if (/^\d{1,2}$/.test(text)) {
    const count = Number.parseInt(text, 10);
    if (count >= 1) return { servesLabel: null, servesCount: count };
  }
  return { servesLabel: text, servesCount: null };
}

/** Valor do campo ao abrir o produto: o texto salvo ou, em produto antigo, o número. */
export function servesInputFromProduct(product: {
  servesLabel?: string | null;
  servesCount?: number | null;
}): string {
  if (product.servesLabel) return product.servesLabel;
  return product.servesCount != null ? String(product.servesCount) : "";
}

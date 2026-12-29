import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const WIDTHS = {
  /** Formulários e telas de detalhe estreitas. */
  narrow: "max-w-3xl",
  /** Padrão: listas, detalhes e formulários largos. */
  default: "max-w-7xl",
  /** Mapas, kanban e telas que usam a largura toda. */
  full: "max-w-none",
} as const;

export type PageShellWidth = keyof typeof WIDTHS;

/**
 * Moldura padrão de uma tela do admin: largura máxima e espaçamento entre blocos.
 * O preenchimento (padding) já vem do `<main>` do AdminLayout, por isso aqui não há `p-*`.
 */
export function PageShell({
  children,
  width = "default",
  className,
}: {
  children: ReactNode;
  width?: PageShellWidth;
  className?: string;
}) {
  return <div className={cn("mx-auto w-full space-y-6", WIDTHS[width], className)}>{children}</div>;
}

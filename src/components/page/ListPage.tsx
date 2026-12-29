import type { ReactNode } from "react";
import { AlertTriangle, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { EmptyState } from "./EmptyState";

export type ListPageEmpty = {
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
};

/** Mensagem legível a partir do erro do useQuery (ApiError, Error ou outro valor). */
function errorMessage(error: unknown): string | undefined {
  if (error instanceof Error && error.message) return error.message;
  return undefined;
}

/**
 * Corpo padrão de uma tela de lista: filtros, e então um só destes estados,
 * nesta ordem: carregando (esqueleto) → erro (com "Tentar de novo") → vazio → conteúdo.
 * Encaixa direto no retorno do useQuery: `isLoading`, `isError`, `error`, `refetch`.
 */
export function ListPage({
  filters,
  isLoading,
  isError,
  error,
  onRetry,
  isEmpty,
  empty,
  skeletonRows = 5,
  loadingLabel = "Carregando lista",
  children,
  className,
}: {
  filters?: ReactNode;
  isLoading: boolean;
  isError?: boolean;
  error?: unknown;
  onRetry?: () => void;
  isEmpty: boolean;
  empty: ListPageEmpty;
  skeletonRows?: number;
  loadingLabel?: string;
  /** A lista em si (normalmente um `<Table>` do ui/table). */
  children: ReactNode;
  className?: string;
}) {
  let body: ReactNode;
  if (isLoading) {
    body = (
      <div role="status" aria-busy="true" aria-label={loadingLabel} className="space-y-3 p-4">
        {Array.from({ length: skeletonRows }, (_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    );
  } else if (isError) {
    const detail = errorMessage(error);
    body = (
      <div role="alert" className="flex flex-col items-center gap-3 px-6 py-12 text-center">
        <AlertTriangle aria-hidden="true" className="h-6 w-6 text-destructive" />
        <div className="space-y-1">
          <p className="text-base font-semibold text-foreground">Não foi possível carregar.</p>
          {detail && <p className="max-w-sm text-sm text-muted-foreground">{detail}</p>}
        </div>
        {onRetry && (
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            <RotateCw aria-hidden="true" />
            Tentar de novo
          </Button>
        )}
      </div>
    );
  } else if (isEmpty) {
    body = <EmptyState {...empty} />;
  } else {
    body = children;
  }

  return (
    <div className={cn("space-y-4", className)}>
      {filters && (
        <div role="search" className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          {filters}
        </div>
      )}
      <Card className="overflow-hidden">{body}</Card>
    </div>
  );
}

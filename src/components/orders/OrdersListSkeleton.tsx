import { Skeleton } from "@/components/ui/skeleton";

const ROWS = 6;

/**
 * Esqueleto da lista de vendas: mesma forma dos cards (mobile) e da tabela (desktop),
 * para a página não "pular" quando os pedidos chegam.
 */
export function OrdersListSkeleton() {
  return (
    <div role="status" aria-busy="true" data-testid="orders-list-skeleton">
      <span className="sr-only">Carregando lista de vendas</span>

      {/* Mobile */}
      <div className="grid md:hidden gap-3" aria-hidden="true">
        <Skeleton className="h-8 w-40 rounded-md" />
        {Array.from({ length: ROWS }).map((_, i) => (
          <div key={i} className="bg-white rounded-xl border border-slate-200/60 p-4 shadow-sm flex flex-col gap-3">
            <div className="flex justify-between items-start">
              <div className="flex flex-col gap-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-20" />
              </div>
              <Skeleton className="h-5 w-16 rounded-full" />
            </div>
            <div className="flex justify-between items-center">
              <Skeleton className="h-6 w-24 rounded-full" />
              <Skeleton className="h-4 w-16" />
            </div>
          </div>
        ))}
      </div>

      {/* Desktop */}
      <div
        className="hidden md:block bg-white rounded-2xl border border-slate-200/60 shadow-sm overflow-hidden"
        aria-hidden="true"
      >
        <div className="grid grid-cols-[100px_1fr_1fr_1fr_1fr_50px] gap-4 px-4 py-3 bg-slate-50/50 border-b border-slate-200/60">
          <Skeleton className="h-4 w-14" />
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-12 justify-self-end" />
          <span />
        </div>
        {Array.from({ length: ROWS }).map((_, i) => (
          <div
            key={i}
            className="grid grid-cols-[100px_1fr_1fr_1fr_1fr_50px] gap-4 items-center px-4 py-4 border-b border-slate-100 last:border-b-0"
          >
            <Skeleton className="h-4 w-14" />
            <div className="flex flex-col gap-2">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-20" />
            </div>
            <Skeleton className="h-6 w-24 rounded-full" />
            <Skeleton className="h-6 w-20 rounded-full" />
            <Skeleton className="h-4 w-16 justify-self-end" />
            <Skeleton className="h-8 w-8 rounded-md justify-self-end" />
          </div>
        ))}
      </div>
    </div>
  );
}

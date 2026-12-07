import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { couriersService } from "@/services/couriers.service";

export interface EditableRouteOrder {
  id: string;
  orderNumber: number;
  status?: string | null;
  customerName?: string | null;
  neighborhood?: string | null;
}

export interface EditableRoute {
  txId: string;
  courierName: string | null;
  orders: EditableRouteOrder[];
}

interface EditCourierRouteDialogProps {
  route: EditableRoute | null;
  /** Pedidos livres no mapa (fora de qualquer rota), que podem entrar nesta. */
  availableOrders: EditableRouteOrder[];
  /** Coordenadas das paradas no mapa, salvas junto para o link do motoboy montar o caminho. */
  coordinatesFor: (orderId: string) => Record<string, unknown> | null;
  onOpenChange: (open: boolean) => void;
}

/** Pedido que já saiu ou foi entregue não sai pelo mapa (a API também confere pagamento/acerto). */
const isLocked = (o: EditableRouteOrder) => o.status === "DISPATCHED" || o.status === "COMPLETED";

/**
 * Alterar uma rota já criada: tirar pedidos que ainda não saíram e incluir pedidos livres do mapa.
 * A taxa do motoboy não muda aqui (ajuste em Motoboys, se precisar).
 */
export default function EditCourierRouteDialog({
  route,
  availableOrders,
  coordinatesFor,
  onOpenChange,
}: EditCourierRouteDialogProps) {
  const queryClient = useQueryClient();
  const [remove, setRemove] = useState<Set<string>>(new Set());
  const [add, setAdd] = useState<Set<string>>(new Set());
  // Sequência das paradas na tela (ids); começa na ordem atual da rota
  const [sequence, setSequence] = useState<string[]>([]);

  const baseOrders = useMemo(() => (route?.orders ?? []).filter((o) => o.status !== "CANCELLED"), [route]);
  const baseIds = baseOrders.map((o) => o.id).join(",");

  useEffect(() => {
    setRemove(new Set());
    setAdd(new Set());
  }, [route?.txId]);

  useEffect(() => {
    setSequence(baseOrders.map((o) => o.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route?.txId, baseIds]);

  const activeOrders = useMemo(() => {
    const byId = new Map(baseOrders.map((o) => [o.id, o]));
    const ordered = sequence.map((id) => byId.get(id)).filter((o): o is EditableRouteOrder => !!o);
    baseOrders.forEach((o) => {
      if (!sequence.includes(o.id)) ordered.push(o);
    });
    return ordered;
  }, [baseOrders, sequence]);
  const reordered = activeOrders.some((o, i) => o.id !== baseOrders[i]?.id);

  const moveStop = (from: number, to: number) => {
    if (to < 0 || to >= activeOrders.length) return;
    const ids = activeOrders.map((o) => o.id);
    const [moved] = ids.splice(from, 1);
    ids.splice(to, 0, moved);
    setSequence(ids);
  };
  const remaining = activeOrders.filter((o) => !remove.has(o.id)).length + add.size;

  const toggle = (setter: typeof setRemove, id: string) =>
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const mutation = useMutation({
    mutationFn: () => {
      const addOrderIds = Array.from(add);
      const stopsCoordinates: Record<string, unknown> = {};
      addOrderIds.forEach((id) => {
        const c = coordinatesFor(id);
        if (c) stopsCoordinates[id] = c;
      });
      return couriersService.editRouteOrders(route!.txId, {
        addOrderIds,
        removeOrderIds: Array.from(remove),
        ...(reordered ? { orderedIds: activeOrders.map((o) => o.id) } : {}),
        stopsCoordinates,
      });
    },
    onSuccess: () => {
      toast.success("Rota atualizada. O motoboy vê a mudança ao abrir o link de novo.");
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["courier-route"] });
      onOpenChange(false);
    },
    onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Não foi possível alterar a rota."),
  });

  const changed = add.size + remove.size > 0 || reordered;

  return (
    <Dialog open={!!route} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-1.5rem)] overflow-y-auto rounded-2xl p-5 sm:w-full sm:max-w-lg sm:rounded-lg sm:p-6">
        <DialogHeader>
          <DialogTitle>Alterar rota{route?.courierName ? ` de ${route.courierName}` : ""}</DialogTitle>
          <DialogDescription>
            Marque o que sai e o que entra, e use as setas para mudar a sequência. Pedido que já saiu ou foi entregue não pode ser tirado.
          </DialogDescription>
        </DialogHeader>

        <section className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Na rota ({activeOrders.length})</h3>
          {activeOrders.map((o, index) => {
            const locked = isLocked(o);
            return (
              <label
                key={o.id}
                className={`flex min-h-11 items-center gap-3 rounded-lg border p-2.5 ${
                  remove.has(o.id) ? "border-rose-200 bg-rose-50" : "bg-white"
                } ${locked ? "opacity-60" : "cursor-pointer"}`}
              >
                <Checkbox
                  checked={remove.has(o.id)}
                  disabled={locked || mutation.isPending}
                  onCheckedChange={() => toggle(setRemove, o.id)}
                  aria-label={`Tirar o pedido #${o.orderNumber} da rota`}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-slate-800">
                    <span className="mr-1 text-slate-400">{index + 1}.</span>#{o.orderNumber} <span className="font-normal text-slate-500">{o.customerName ?? ""}</span>
                  </span>
                  <span className="block truncate text-xs text-slate-500">
                    {locked ? "Já saiu ou foi entregue" : remove.has(o.id) ? "Vai sair da rota" : o.neighborhood ?? ""}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-0.5" onClick={(e) => e.preventDefault()}>
                  <button
                    type="button"
                    disabled={index === 0 || mutation.isPending}
                    onClick={() => moveStop(index, index - 1)}
                    className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-20"
                    aria-label={`Subir o pedido #${o.orderNumber}`}
                  >
                    <ChevronUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={index === activeOrders.length - 1 || mutation.isPending}
                    onClick={() => moveStop(index, index + 1)}
                    className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-20"
                    aria-label={`Descer o pedido #${o.orderNumber}`}
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                </span>
                {!locked && <Trash2 className="h-4 w-4 shrink-0 text-rose-400" />}
              </label>
            );
          })}
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Incluir pedidos livres ({availableOrders.length})
          </h3>
          {availableOrders.length === 0 ? (
            <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500">Nenhum pedido livre no mapa agora.</p>
          ) : (
            availableOrders.map((o) => (
              <label
                key={o.id}
                className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border p-2.5 ${
                  add.has(o.id) ? "border-emerald-200 bg-emerald-50" : "bg-white"
                }`}
              >
                <Checkbox
                  checked={add.has(o.id)}
                  disabled={mutation.isPending}
                  onCheckedChange={() => toggle(setAdd, o.id)}
                  aria-label={`Incluir o pedido #${o.orderNumber} na rota`}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-slate-800">
                    #{o.orderNumber} <span className="font-normal text-slate-500">{o.customerName ?? ""}</span>
                  </span>
                  <span className="block truncate text-xs text-slate-500">{o.neighborhood ?? ""}</span>
                </span>
                <Plus className="h-4 w-4 shrink-0 text-emerald-500" />
              </label>
            ))
          )}
        </section>

        {changed && remaining === 0 && (
          <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
            A rota ficaria vazia. Para isso, use "Cancelar rota".
          </p>
        )}
        <p className="text-xs text-slate-500">
          Os pedidos novos entram no fim da rota (use as setas para reordenar). A taxa do motoboy não muda aqui: ajuste em Motoboys se precisar.
        </p>

        <Button
          className="h-11 w-full sm:h-10"
          disabled={!changed || remaining === 0 || mutation.isPending}
          onClick={() => mutation.mutate()}
        >
          {mutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Salvar alterações
        </Button>
      </DialogContent>
    </Dialog>
  );
}

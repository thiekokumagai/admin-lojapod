import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useStoreRealtime } from "@/hooks/useStoreRealtime";
import { ArrowLeft, Bike, CheckCheck, CheckCircle2, Info, Loader2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getAuthSession } from "@/lib/auth";
import { formatPaymentMethod } from "@/utils/payment-method";
import { maskMoneyInput, type CashCheckStatus } from "@/utils/daily-cash-check";
import {
  courierSettlementService,
  type CourierDayOrder,
  type SettlementMethod,
} from "@/services/courier-settlement.service";
import {
  buildSettlementRows,
  changeFromDrawerKey,
  effectiveMethod,
  isSettlementMethod,
  pendingOrders,
  settlementMethodsFor,
  summarizeSettlement,
  type SettlementRowKey,
} from "@/utils/courier-settlement";
import { useConfirm } from "@/components/page";

const STORE_TIMEZONE = "America/Campo_Grande";
const brl = (n?: number | null) => (Number(n) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const todayInStore = () => new Intl.DateTimeFormat("en-CA", { timeZone: STORE_TIMEZONE }).format(new Date());
const storeId = () => getAuthSession()?.user?.storeId ?? "store";

const STATUS_STYLE: Record<CashCheckStatus, { text: string; className: string }> = {
  ok: { text: "Confere", className: "text-emerald-700 bg-emerald-50 border-emerald-200" },
  over: { text: "Sobrando", className: "text-amber-700 bg-amber-50 border-amber-200" },
  short: { text: "Faltando", className: "text-red-700 bg-red-50 border-red-200" },
  pending: { text: "A conferir", className: "text-slate-500 bg-slate-50 border-slate-200" },
};

function StatusBadge({ status }: { status: CashCheckStatus }) {
  const s = STATUS_STYLE[status];
  return <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-semibold ${s.className}`}>{s.text}</span>;
}

function DifferenceText({ value }: { value: number | null }) {
  if (value === null) return <span className="text-slate-500">—</span>;
  const color = Math.abs(value) < 0.005 ? "text-emerald-700" : value > 0 ? "text-amber-700" : "text-red-700";
  return (
    <span className={`font-semibold ${color}`}>
      {value > 0 ? "+" : ""}
      {brl(value)}
    </span>
  );
}

/** O que foi digitado em "Trouxe" fica só neste navegador, por loja, dia e motoboy. */
const broughtKey = (date: string, courierId: string) => `courier-settlement:${storeId()}:${date}:${courierId}`;

function loadBrought(date: string, courierId: string): Partial<Record<SettlementRowKey, string>> {
  try {
    return JSON.parse(localStorage.getItem(broughtKey(date, courierId)) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

function loadChangeFromDrawer(): boolean {
  return localStorage.getItem(changeFromDrawerKey(storeId())) !== "false";
}

export default function CourierSettlementPage() {
  const { confirm, confirmDialog } = useConfirm();
  const [searchParams, setSearchParams] = useSearchParams();
  const date = searchParams.get("date") || todayInStore();
  const queryClient = useQueryClient();

  const { data, isLoading, isError } = useQuery({
    queryKey: ["courier-settlement", date],
    queryFn: () => courierSettlementService.get(date),
  });

  useStoreRealtime(() => {
    queryClient.invalidateQueries({ queryKey: ["courier-settlement", date] });
  });

  const couriers = data?.couriers ?? [];
  const pixOnTerminal = !!data?.pixOnTerminal;
  const methodOptions = useMemo(() => settlementMethodsFor(pixOnTerminal), [pixOnTerminal]);
  const courierId = searchParams.get("courier") || couriers[0]?.courierId || "";
  const courier = couriers.find((c) => c.courierId === courierId) ?? null;

  const [overrides, setOverrides] = useState<Record<string, SettlementMethod | undefined>>({});
  const [brought, setBrought] = useState<Partial<Record<SettlementRowKey, string>>>({});
  const [changeFromDrawer, setChangeFromDrawer] = useState(loadChangeFromDrawer);
  const [updatedRows, setUpdatedRows] = useState<Record<string, boolean>>({});
  const prevExpectedRef = useRef<Record<string, number>>({});

  useEffect(() => {
    setBrought(courierId ? loadBrought(date, courierId) : {});
    setOverrides({});
  }, [date, courierId]);

  useEffect(() => {
    if (!courierId) return;
    try {
      localStorage.setItem(broughtKey(date, courierId), JSON.stringify(brought));
    } catch {
      /* sem espaço ou modo privado: segue só na tela */
    }
  }, [date, courierId, brought]);

  useEffect(() => {
    localStorage.setItem(changeFromDrawerKey(storeId()), String(changeFromDrawer));
  }, [changeFromDrawer]);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    next.set(key, value);
    setSearchParams(next, { replace: true });
  };

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["courier-settlement"] });
    queryClient.invalidateQueries({ queryKey: ["daily-cash-check"] });
    queryClient.invalidateQueries({ queryKey: ["orders"] });
  };

  const receiveMutation = useMutation({
    mutationFn: (orders: CourierDayOrder[]) =>
      courierSettlementService.receive(
        orders.map((o) => {
          const override = overrides[o.id];
          return override && override !== o.method ? { orderId: o.id, paymentMethod: override } : { orderId: o.id };
        }),
      ),
    onSuccess: (res) => {
      toast.success(
        res.received.length === 1
          ? `Pedido #${res.received[0].orderNumber} recebido no sistema.`
          : `${res.received.length} pedidos recebidos no sistema (${brl(res.total)}).`,
      );
      refresh();
    },
    onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Não foi possível dar baixa."),
  });

  const returnMutation = useMutation({
    mutationFn: (orderId: string) => courierSettlementService.returnOrder(orderId),
    onSuccess: (res) => {
      toast.success(`Pedido #${res.orderNumber} voltou: saiu da rota e está livre no mapa.`);
      refresh();
    },
    onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Não foi possível marcar que voltou."),
  });

  const busy = receiveMutation.isPending || returnMutation.isPending;
  const pending = courier ? pendingOrders(courier) : [];
  const rows = useMemo(
    () => (courier ? buildSettlementRows(courier, overrides, brought, changeFromDrawer, { pixOnTerminal }) : []),
    [courier, overrides, brought, changeFromDrawer, pixOnTerminal],
  );
  const summary = useMemo(() => summarizeSettlement(rows), [rows]);

  useEffect(() => {
    if (!courier) return;
    const changed: Record<string, boolean> = {};
    let hasChanges = false;

    rows.forEach((r) => {
      const prev = prevExpectedRef.current[r.key];
      const userHasTyped = !!brought[r.key] && brought[r.key]!.trim() !== "";
      if (prev !== undefined && prev !== r.expected && userHasTyped) {
        changed[r.key] = true;
        hasChanges = true;
      }
      prevExpectedRef.current[r.key] = r.expected;
    });

    if (hasChanges) {
      setUpdatedRows((prev) => ({ ...prev, ...changed }));
      const timer = setTimeout(() => {
        setUpdatedRows((prev) => {
          const next = { ...prev };
          Object.keys(changed).forEach((k) => delete next[k]);
          return next;
        });
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [rows, brought, courier]);

  const handleReturn = async (o: CourierDayOrder) => {
    if (
      (await confirm({ title: `O pedido #${o.orderNumber} voltou com ${courier?.courierName} sem ser entregue?`, description: "Ele sai da rota, volta para Em preparo e não é dado como pago. Depois pode sair numa nova rota.", confirmLabel: "Sim, voltou", destructive: false }))
    ) {
      returnMutation.mutate(o.id);
    }
  };

  const handleReceiveAll = async () => {
    if (pending.length === 0) return;
    const total = pending.reduce((acc, o) => acc + o.totalOrder, 0);
    if (
      (await confirm({ title: `Dar baixa em ${pending.length} pedido(s) de ${courier?.courierName}, total ${brl(total)}?`, description: "Os pedidos ficam como pagos e entram no caixa de hoje. Confira antes a forma de pagamento de cada um. Se algum pedido não puder ser recebido, nenhum é.", confirmLabel: "Dar baixa", destructive: false }))
    ) {
      receiveMutation.mutate(pending);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link to="/financeiro/conferencia" className="mb-1 inline-flex items-center text-xs text-slate-500 hover:text-slate-700">
            <ArrowLeft className="mr-1 h-3 w-3" /> Conferência do Dia
          </Link>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <Bike className="h-6 w-6 text-primary" /> Acerto do Motoboy
          </h1>
        </div>
        <div className="w-full sm:w-auto">
          <Label htmlFor="settlement-date">Dia</Label>
          <Input
            id="settlement-date"
            type="date"
            value={date}
            max={todayInStore()}
            onChange={(e) => e.target.value && setParam("date", e.target.value)}
            className="h-11 w-full sm:h-10 sm:w-44"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando...
        </div>
      ) : isError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          Não foi possível carregar o acerto deste dia. Tente atualizar.
        </div>
      ) : couriers.length === 0 ? (
        <p className="rounded-xl border p-4 text-sm text-slate-500">Nenhuma rota enviada para motoboy neste dia.</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Motoboys do dia">
            {couriers.map((c) => {
              const open = pendingOrders(c).length;
              return (
                <button
                  key={c.courierId}
                  type="button"
                  role="tab"
                  aria-selected={c.courierId === courierId}
                  onClick={() => setParam("courier", c.courierId)}
                  className={`min-h-11 rounded-full border px-4 py-2 text-sm font-medium sm:min-h-0 ${
                    c.courierId === courierId ? "border-primary bg-primary text-primary-foreground" : "bg-white text-slate-700"
                  }`}
                >
                  {c.courierName}
                  {open > 0 ? ` · ${open} a acertar` : " ✓"}
                </button>
              );
            })}
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              <b>Recebido</b> e <b>Receber todos</b> dão baixa no sistema: o pedido fica pago e entra no caixa de hoje.{" "}
              <b>Voltou</b> tira o pedido da rota, sem dar como pago, para sair de novo. O valor digitado em{" "}
              <b>Trouxe</b> só confere, não grava nada.
            </p>
          </div>

          {courier && (
            <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_480px] xl:grid-cols-[minmax(0,1fr)_520px]">
              <Card className="min-w-0">
                <CardHeader className="flex flex-col gap-2 space-y-0 p-4 pb-3 sm:flex-row sm:items-center sm:justify-between sm:p-6 sm:pb-3">
                  <div>
                    <CardTitle className="text-base">Pedidos de {courier.courierName}</CardTitle>
                    <p className="text-xs text-slate-500">
                      {courier.routeCount} rota(s) · {courier.orders.length} pedido(s) · taxa das corridas {brl(courier.feeTotal)}
                    </p>
                  </div>
                  <Button
                    onClick={handleReceiveAll}
                    disabled={busy || pending.length === 0}
                    className="h-11 w-full sm:h-10 sm:w-auto"
                  >
                    <CheckCheck className="mr-1 h-4 w-4" />
                    {pending.length > 0 ? `Receber todos (${pending.length})` : "Tudo recebido"}
                  </Button>
                </CardHeader>
                <CardContent className="space-y-4 p-4 pt-0 sm:p-6 sm:pt-0">
                  {courier.orders.length === 0 && <p className="text-sm text-slate-500">Nenhum pedido nas rotas deste motoboy.</p>}
                  {/* grid-cols-1 = minmax(0,1fr): sem isso a coluna implícita "auto" cresce até o
                      <select> mais largo e todos os cards passam da borda no celular */}
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {courier.orders.map((o) => {
                      const paid = o.paymentStatus === "PAID";
                      const method = effectiveMethod(o, overrides);
                      return (
                        <div
                          key={o.id}
                          data-testid={`order-card-${o.orderNumber}`}
                          className={`flex min-w-0 flex-col justify-between gap-3 rounded-xl border p-3 ${paid ? "bg-slate-50" : "bg-white"}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-semibold text-slate-800">
                                #{o.orderNumber} <span className="font-normal text-slate-500">{o.customerName}</span>
                              </p>
                              <p className="break-words text-xs text-slate-500">
                                {o.neighborhood ?? ""}
                                {method === "cash" && o.changeAmount > 0 ? `${o.neighborhood ? " · " : ""}troco ${brl(o.changeAmount)}` : ""}
                              </p>
                            </div>
                            <div className="shrink-0 text-right">
                              <p className="text-lg font-bold leading-tight">{brl(o.totalOrder)}</p>
                              {paid ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                                  <CheckCircle2 className="h-3 w-3" /> Recebido
                                </span>
                              ) : (
                                <span className="text-xs font-semibold text-amber-700">Falta acertar</span>
                              )}
                            </div>
                          </div>

                          {paid ? (
                            <p className="text-xs text-slate-500">
                              {method === "pix" && pixOnTerminal ? "Pix na maquininha" : formatPaymentMethod(o.paymentMethod, "Outros")}
                            </p>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2">
                              {isSettlementMethod(o.method) ? (
                                <select
                                  aria-label={`Forma de pagamento do pedido #${o.orderNumber}`}
                                  value={method ?? ""}
                                  onChange={(e) =>
                                    setOverrides((prev) => ({ ...prev, [o.id]: e.target.value as SettlementMethod }))
                                  }
                                  className="h-11 min-w-0 flex-1 basis-full rounded-md border bg-white px-2 text-sm sm:h-9 sm:basis-0"
                                  disabled={busy}
                                >
                                  {methodOptions.map((m) => (
                                    <option key={m.value} value={m.value}>
                                      {m.label}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <span className="flex-1 text-xs text-slate-500">{formatPaymentMethod(o.paymentMethod, "Outros")}</span>
                              )}
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-10 flex-1 sm:h-9 sm:flex-none"
                                disabled={busy}
                                onClick={() => receiveMutation.mutate([o])}
                              >
                                <CheckCircle2 className="mr-1 h-3 w-3" /> Recebido
                              </Button>
                              {o.status !== "COMPLETED" && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-10 flex-1 text-amber-700 sm:h-9 sm:flex-none"
                                  disabled={busy}
                                  onClick={() => handleReturn(o)}
                                >
                                  <Undo2 className="mr-1 h-3 w-3" /> Voltou
                                </Button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {courier.returnedOrders.length > 0 && (
                    <div className="rounded-xl bg-amber-50 p-3">
                      <p className="text-xs font-semibold text-amber-800">
                        Voltaram sem entregar ({courier.returnedOrders.length}) · fora do que ele deve trazer
                      </p>
                      <ul className="mt-1 grid grid-cols-1 gap-x-6 divide-y divide-amber-100 text-sm md:grid-cols-2 md:divide-y-0">
                        {courier.returnedOrders.map((o) => (
                          <li key={`returned-${o.id}`} className="flex min-w-0 items-center justify-between gap-2 py-1.5">
                            <span className="min-w-0 break-words">
                              #{o.orderNumber} <span className="text-slate-500">{o.customerName}</span>
                              {o.isCash && o.changeAmount > 0 && changeFromDrawer && (
                                <span className="block text-xs text-slate-500">troco {brl(o.changeAmount)} volta com ele</span>
                              )}
                            </span>
                            <span className="shrink-0 text-slate-500 line-through">{brl(o.totalOrder)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </CardContent>
              </Card>

              <div className="space-y-4 lg:sticky lg:top-4">
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: "Esperado", value: <span>{brl(summary.expected)}</span> },
                    { label: "Trouxe", value: <span>{brl(summary.brought)}</span> },
                    {
                      label: "Diferença",
                      value: <DifferenceText value={summary.status === "pending" && summary.brought === 0 ? null : summary.difference} />,
                    },
                  ].map((box) => (
                    <div key={box.label} className="min-w-0 rounded-xl border bg-card p-2.5 sm:p-3">
                      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{box.label}</p>
                      <p className="mt-1 break-words text-sm font-bold sm:text-base">{box.value}</p>
                    </div>
                  ))}
                </div>

                <Card>
                  <CardHeader className="space-y-2 pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-base">O que ele trouxe</CardTitle>
                      <StatusBadge status={summary.status} />
                    </div>
                    <label className="flex items-center gap-2 text-xs text-slate-600">
                      <input type="checkbox" checked={changeFromDrawer} onChange={(e) => setChangeFromDrawer(e.target.checked)} />
                      O troco que o motoboy leva sai da gaveta
                    </label>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="divide-y">
                      {rows.map((r) => (
                        <div
                          key={r.key}
                          className={`flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5 transition-colors duration-700 sm:flex-nowrap ${
                            updatedRows[r.key] ? "bg-amber-100/70 rounded-lg px-2 animate-pulse" : ""
                          }`}
                        >
                          <div className="min-w-0 flex-1 basis-full sm:basis-0">
                            <div className="flex items-center gap-1.5">
                              <p className="text-sm font-medium text-slate-800">{r.label}</p>
                              {updatedRows[r.key] && (
                                <span className="inline-flex items-center rounded bg-amber-200 px-1.5 py-0.5 text-xs font-bold text-amber-900">
                                  atualizado agora
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500">
                              Esperado <b>{brl(r.expected)}</b> · {r.orderCount} pedido(s)
                              {r.change > 0 ? ` · inclui troco ${brl(r.change)}` : ""}
                            </p>
                            {r.optional && <p className="text-xs text-slate-500">Conferir no extrato (opcional)</p>}
                          </div>
                          <Input
                            aria-label={`Valor trazido em ${r.label}`}
                            type="text"
                            inputMode="decimal"
                            placeholder="0,00"
                            value={brought[r.key] ?? ""}
                            onChange={(e) => setBrought((prev) => ({ ...prev, [r.key]: maskMoneyInput(e.target.value) }))}
                            className="h-11 min-w-0 flex-1 text-right sm:h-9 sm:w-28 sm:flex-none"
                          />
                          <div className="w-24 shrink-0 text-right text-sm">
                            <DifferenceText value={r.difference} />
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="rounded-lg bg-slate-50 p-2 text-xs text-slate-500">
                      {summary.pending > 0
                        ? `${summary.pending} forma(s) ainda sem valor. `
                        : pending.length > 0
                          ? `${pending.length} pedido(s) ainda sem baixa. `
                          : ""}
                      Maquininha: digite o total do fechamento (ou a soma dos comprovantes)
                      {pixOnTerminal ? ", com cartão e Pix separados." : "."}
                      {!pixOnTerminal && " Pix cai direto na conta: confira no extrato."}
                    </p>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}
        </>
      )}
      {confirmDialog}
    </div>
  );
}

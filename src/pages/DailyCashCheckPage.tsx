import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useStoreRealtime } from "@/hooks/useStoreRealtime";
import { AlertTriangle, Bike, CheckCircle2, ChevronDown, ClipboardCheck, Eraser, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cashRegisterService } from "@/services/cash-register.service";
import { useSettings } from "@/hooks/useSettings";
import { getStoreTimezone, getLocalDateKey } from "@/utils/date-timezone";
import { getAuthSession } from "@/lib/auth";
import { formatPaymentMethod } from "@/utils/payment-method";
import { changeFromDrawerKey } from "@/utils/courier-settlement";
import {
  CASH_LABEL,
  buildCashCheckRows,
  maskMoneyInput,
  parseMoneyInput,
  summarizeCashCheck,
  type CashCheckStatus,
} from "@/utils/daily-cash-check";

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const timeInStore = (value: string | null, timeZone: string) =>
  value
    ? new Intl.DateTimeFormat("pt-BR", { timeZone, hour: "2-digit", minute: "2-digit" }).format(
        new Date(value),
      )
    : "—";

const STATUS_STYLE: Record<CashCheckStatus, { text: string; className: string }> = {
  ok: { text: "Confere", className: "text-emerald-700 bg-emerald-50 border-emerald-200" },
  over: { text: "Sobrando", className: "text-amber-700 bg-amber-50 border-amber-200" },
  short: { text: "Faltando", className: "text-red-700 bg-red-50 border-red-200" },
  pending: { text: "A conferir", className: "text-slate-500 bg-slate-50 border-slate-200" },
};

const ORDER_STATUS_LABEL: Record<string, string> = {
  PENDING: "Novo",
  CONFIRMED: "Em preparo",
  DISPATCHED: "Saiu para entrega",
  COMPLETED: "Entregue",
};

interface SavedCounts {
  changeFund: string;
  counted: Record<string, string>;
}

const EMPTY_COUNTS: SavedCounts = { changeFund: "", counted: {} };

const storeIdOf = () => getAuthSession()?.user?.storeId ?? "store";

/** As contagens ficam só neste navegador (por loja e dia), para não sumirem ao recarregar. */
const storageKey = (date: string) => `daily-cash-check:${storeIdOf()}:${date}`;

function loadCounts(date: string): SavedCounts {
  try {
    const raw = localStorage.getItem(storageKey(date));
    if (raw) {
      const parsed = JSON.parse(raw);
      return { changeFund: String(parsed.changeFund ?? ""), counted: parsed.counted ?? {} };
    }
  } catch {
    /* contagem salva inválida: começa do zero */
  }
  return EMPTY_COUNTS;
}

function StatusBadge({ status }: { status: CashCheckStatus }) {
  const s = STATUS_STYLE[status];
  return <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-semibold ${s.className}`}>{s.text}</span>;
}

function DifferenceText({ value }: { value: number | null }) {
  if (value === null) return <span className="text-slate-500">—</span>;
  const status = Math.abs(value) < 0.005 ? "ok" : value > 0 ? "over" : "short";
  const color = status === "ok" ? "text-emerald-700" : status === "over" ? "text-amber-700" : "text-red-700";
  return (
    <span className={`font-semibold ${color}`}>
      {value > 0 ? "+" : ""}
      {brl(value)}
    </span>
  );
}

/** Seção que só serve para consulta: começa fechada. */
function Collapsible({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <details className="group rounded-xl border bg-card">
      <summary className="flex cursor-pointer list-none items-center justify-between p-4 text-sm font-semibold text-slate-800">
        <span>{title}</span>
        <ChevronDown className="h-4 w-4 text-slate-500 transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t px-4 pb-4 pt-2">{children}</div>
    </details>
  );
}

export default function DailyCashCheckPage() {
  const { data: settings } = useSettings();
  const storeTimeZone = useMemo(() => getStoreTimezone(settings), [settings]);
  const todayStr = useMemo(() => getLocalDateKey(storeTimeZone), [storeTimeZone]);
  const [date, setDate] = useState(todayStr);
  const [counts, setCounts] = useState<SavedCounts>(() => loadCounts(todayStr));

  useEffect(() => {
    setCounts(loadCounts(date));
  }, [date]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey(date), JSON.stringify(counts));
    } catch {
      /* sem espaço ou modo privado: segue só na tela */
    }
  }, [date, counts]);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["daily-cash-check", date],
    queryFn: () => cashRegisterService.getDailyCheck(date),
    enabled: !!date,
  });

  const queryClient = useQueryClient();

  useStoreRealtime(() => {
    queryClient.invalidateQueries({ queryKey: ["daily-cash-check", date] });
  });

  const [updatedRows, setUpdatedRows] = useState<Record<string, boolean>>({});
  const prevExpectedRef = useRef<Record<string, number>>({});

  const changeFund = parseMoneyInput(counts.changeFund) ?? 0;
  const rows = useMemo(
    () => buildCashCheckRows(data?.methods ?? [], counts.counted, changeFund),
    [data?.methods, counts.counted, changeFund],
  );
  const summary = useMemo(() => summarizeCashCheck(rows), [rows]);

  useEffect(() => {
    if (!data?.methods) return;
    const changed: Record<string, boolean> = {};
    let hasChanges = false;

    rows.forEach((row) => {
      const prev = prevExpectedRef.current[row.label];
      const userHasTyped = !!counts.counted[row.label] && counts.counted[row.label].trim() !== "";
      if (prev !== undefined && prev !== row.expected && userHasTyped) {
        changed[row.label] = true;
        hasChanges = true;
      }
      prevExpectedRef.current[row.label] = row.expected;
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
  }, [rows, counts.counted, data]);

  const setCounted = (label: string, value: string) =>
    setCounts((prev) => ({ ...prev, counted: { ...prev.counted, [label]: value } }));

  // Motoboys: o detalhe e as baixas ficam no Acerto do Motoboy; aqui só o que ainda está com eles
  const couriers = data?.couriers ?? [];
  const pendingCouriers = couriers.filter((c) => c.pendingCount > 0);
  const pendingTotal = pendingCouriers.reduce((acc, c) => acc + c.pendingTotal, 0);
  // Mesma opção do Acerto do Motoboy (padrão: o troco sai da gaveta)
  const changeFromDrawer = localStorage.getItem(changeFromDrawerKey(storeIdOf())) !== "false";
  const changeWithCouriers = changeFromDrawer ? pendingCouriers.reduce((acc, c) => acc + c.pendingChange, 0) : 0;
  const cardWithCouriers = pendingCouriers.reduce((acc, c) => acc + c.pendingCard, 0);
  const settlementLink = `/financeiro/atual/acerto-motoboy?date=${date}`;

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <ClipboardCheck className="h-6 w-6 text-primary" /> Conferência do Dia
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Compare o que o sistema recebeu com o que você contou (gaveta, maquininha e extrato). Nada é gravado no
            caixa.
          </p>
        </div>
        <div className="w-full md:w-auto">
          <Label htmlFor="cash-check-date">Dia</Label>
          <Input
            id="cash-check-date"
            type="date"
            value={date}
            max={todayStr}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="h-11 w-full md:h-10 md:w-44"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando o dia...
        </div>
      ) : isError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          Não foi possível carregar a conferência deste dia. Tente atualizar.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3 md:gap-4">
            <Card>
              <CardHeader className="p-4 pb-1 md:p-6 md:pb-2">
                <CardTitle className="text-sm font-medium text-slate-500">Esperado</CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0 md:p-6 md:pt-0">
                <p className="text-xl font-bold md:text-2xl">{brl(summary.expected)}</p>
                <p className="text-xs text-slate-500">
                  {data?.orderCount ?? 0} pedido(s) pago(s){changeFund > 0 ? ` + fundo de troco ${brl(changeFund)}` : ""}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="p-4 pb-1 md:p-6 md:pb-2">
                <CardTitle className="text-sm font-medium text-slate-500">Contado</CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0 md:p-6 md:pt-0">
                <p className="text-xl font-bold md:text-2xl">{brl(summary.counted)}</p>
                <p className="text-xs text-slate-500">
                  {summary.pending > 0 ? `${summary.pending} forma(s) ainda sem contagem` : "Todas as formas contadas"}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="p-4 pb-1 md:p-6 md:pb-2">
                <CardTitle className="text-sm font-medium text-slate-500">Diferença</CardTitle>
              </CardHeader>
              <CardContent className="flex items-center justify-between p-4 pt-0 md:p-6 md:pt-0">
                <p className="text-xl font-bold md:text-2xl">
                  <DifferenceText value={summary.status === "pending" ? null : summary.difference} />
                </p>
                {summary.status === "ok" ? (
                  <CheckCircle2 className="h-7 w-7 text-emerald-600" />
                ) : summary.status === "pending" ? null : (
                  <AlertTriangle className="h-7 w-7 text-amber-600" />
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle className="text-base">Por forma de pagamento</CardTitle>
              <Button variant="ghost" size="sm" onClick={() => setCounts(EMPTY_COUNTS)} className="text-slate-500">
                <Eraser className="mr-1 h-4 w-4" /> Limpar contagem
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-col gap-1 rounded-xl bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between">
                <Label htmlFor="cash-check-fund" className="text-sm">
                  Fundo de troco (dinheiro que já estava na gaveta no início do dia)
                </Label>
                <Input
                  id="cash-check-fund"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={counts.changeFund}
                  onChange={(e) => setCounts((prev) => ({ ...prev, changeFund: maskMoneyInput(e.target.value) }))}
                  className="h-11 w-full sm:h-10 sm:w-36"
                />
              </div>

              {/* No celular cada forma vira um bloco (sem rolagem lateral); no desktop segue tabela */}
              <div className="md:overflow-x-auto">
                <table className="block w-full text-sm md:table">
                  <thead className="hidden md:table-header-group">
                    <tr className="border-b text-left text-xs uppercase tracking-wide text-slate-500">
                      <th className="py-2 pr-3">Forma</th>
                      <th className="py-2 pr-3 text-right">Sistema</th>
                      <th className="py-2 pr-3 text-right">Esperado</th>
                      <th className="py-2 pr-3">Contado</th>
                      <th className="py-2 pr-3 text-right">Diferença</th>
                      <th className="py-2">Situação</th>
                    </tr>
                  </thead>
                  <tbody className="block md:table-row-group">
                    {rows.map((row) => (
                      <tr
                        key={row.label}
                        className={`grid grid-cols-2 items-center gap-x-3 gap-y-2 border-b py-3 last:border-0 transition-colors duration-700 md:table-row md:py-0 ${
                          updatedRows[row.label] ? "bg-amber-100/70 animate-pulse" : ""
                        }`}
                      >
                        <td className="order-1 min-w-0 md:table-cell md:py-2 md:pr-3">
                          <div className="flex items-center gap-1.5">
                            <p className="font-medium text-slate-800">{row.label}</p>
                            {updatedRows[row.label] && (
                              <span className="inline-flex items-center rounded bg-amber-200 px-1.5 py-0.5 text-xs font-bold text-amber-900">
                                atualizado agora
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500">{row.orderCount} pedido(s)</p>
                          {row.label === CASH_LABEL && changeWithCouriers > 0 && (
                            <p className="text-xs font-medium text-amber-700">Troco com motoboys: {brl(changeWithCouriers)}</p>
                          )}
                        </td>
                        <td className="order-3 md:table-cell md:py-2 md:pr-3 md:text-right">
                          <span className="block text-xs uppercase tracking-wide text-slate-500 md:hidden">Sistema</span>
                          {brl(row.system)}
                        </td>
                        <td className="order-4 text-right font-medium md:table-cell md:py-2 md:pr-3">
                          <span className="block text-xs font-normal uppercase tracking-wide text-slate-500 md:hidden">
                            Esperado
                          </span>
                          {brl(row.expected)}
                        </td>
                        <td className="order-5 md:table-cell md:py-2 md:pr-3">
                          <span className="block text-xs uppercase tracking-wide text-slate-500 md:hidden">Contado</span>
                          <Input
                            aria-label={`Valor contado em ${row.label}`}
                            type="text"
                            inputMode="decimal"
                            placeholder="0,00"
                            value={counts.counted[row.label] ?? ""}
                            onChange={(e) => setCounted(row.label, maskMoneyInput(e.target.value))}
                            className="h-11 w-full md:h-9 md:w-32"
                          />
                        </td>
                        <td className="order-6 self-end text-right md:table-cell md:py-2 md:pr-3">
                          <span className="block text-xs uppercase tracking-wide text-slate-500 md:hidden">Diferença</span>
                          <span className="inline-flex h-11 items-center md:h-auto">
                            <DifferenceText value={row.difference} />
                          </span>
                        </td>
                        <td className="order-2 justify-self-end md:table-cell md:py-2">
                          <StatusBadge status={row.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-slate-500">
                {CASH_LABEL}: conte a gaveta inteira, com o fundo de troco. Cartão e Pix: use o total da maquininha ou do
                extrato do dia.
                {cardWithCouriers > 0 && ` Maquininha com motoboys ainda sem acerto: ${brl(cardWithCouriers)} (comprovantes estão com eles).`}
              </p>
            </CardContent>
          </Card>

          {couriers.length > 0 && (
            <div
              data-testid="couriers-notice"
              className={`flex flex-col gap-2 rounded-xl border p-3 text-sm sm:flex-row sm:items-center sm:justify-between ${
                pendingCouriers.length > 0 ? "border-amber-200 bg-amber-50" : "border-emerald-200 bg-emerald-50"
              }`}
            >
              <span className="flex items-center gap-2">
                <Bike className="h-4 w-4" />
                {pendingCouriers.length > 0
                  ? `Motoboys: ${pendingCouriers.length} com acerto pendente (${brl(pendingTotal)} em pedidos sem baixa)`
                  : "Motoboys: tudo acertado ✓"}
              </span>
              {pendingCouriers.length > 0 && (
                <Button asChild size="sm" variant="outline" className="h-11 w-full sm:h-9 sm:w-auto">
                  <Link to={settlementLink}>Acertar motoboys</Link>
                </Button>
              )}
            </div>
          )}

          <Collapsible
            title={
              data?.unpaidOrders.length
                ? `${data.unpaidOrders.length} pedido(s) sem baixa · ${brl(data.unpaidTotal)}`
                : "Pedidos sem baixa: nenhum"
            }
          >
            {data?.unpaidOrders.length ? (
              <ul className="max-h-80 divide-y overflow-auto text-sm">
                {data.unpaidOrders.map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0 break-words">
                      <span className="font-medium">#{o.orderNumber}</span>{" "}
                      <span className="text-slate-500">{o.customerName}</span>
                      <span className="block text-xs text-slate-500">
                        {timeInStore(o.createdAt, storeTimeZone)} · {formatPaymentMethod(o.paymentMethod, "Outros")} ·{" "}
                        {ORDER_STATUS_LABEL[o.status] ?? o.status}
                      </span>
                      {o.courierId && (
                        <Link
                          to={`${settlementLink}&courier=${o.courierId}`}
                          className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
                        >
                          <Bike className="h-3 w-3" /> {o.courierName} · acertar
                        </Link>
                      )}
                    </span>
                    <span className="shrink-0 font-medium">{brl(o.totalOrder)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">Todos os pedidos do dia estão pagos ou cancelados.</p>
            )}
            <p className="mt-3 text-xs text-slate-500">
              Não entram no esperado. Se um deles já foi recebido e não teve baixa, ele explica uma sobra.
            </p>
          </Collapsible>

          <Collapsible title={`Pedidos pagos no dia (${data?.orders.length ?? 0})`}>
            {data?.orders.length ? (
              <ul className="max-h-80 divide-y overflow-auto text-sm">
                {data.orders.map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0 break-words">
                      <span className="font-medium">#{o.orderNumber}</span>{" "}
                      <span className="text-slate-500">{o.customerName}</span>
                      <span className="block text-xs text-slate-500">
                        {timeInStore(o.paymentDate, storeTimeZone)} · {formatPaymentMethod(o.paymentMethod, "Outros")}
                      </span>
                    </span>
                    <span className="shrink-0 font-medium">{brl(o.totalReceived)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">Nenhum pedido pago neste dia.</p>
            )}
          </Collapsible>

          <Collapsible title={`Lançamentos manuais do dia (${data?.transactions.length ?? 0})`}>
            {data?.transactions.length ? (
              <ul className="max-h-80 divide-y overflow-auto text-sm">
                {data.transactions.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0 break-words">
                      {t.description}
                      <span className="block text-xs text-slate-500">{timeInStore(t.date, storeTimeZone)}</span>
                    </span>
                    <span className={`shrink-0 font-medium ${t.type === "OUTFLOW" ? "text-red-600" : "text-emerald-700"}`}>
                      {t.type === "OUTFLOW" ? "−" : "+"}
                      {brl(t.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">Nenhuma entrada ou saída manual neste dia.</p>
            )}
            <p className="mt-3 text-xs text-slate-500">
              Não entram no esperado. Se alguma saiu da gaveta em dinheiro, ela explica uma falta em {CASH_LABEL}.
            </p>
          </Collapsible>
        </>
      )}
    </div>
  );
}

import React, { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { couriersService } from "@/services/couriers.service";
import { buildSingleStopMapsUrl, buildSingleStopWazeUrl, buildGoogleMapsRouteChunks, openExternalMapUrl } from "@/utils/delivery-maps-links";
import { openWhatsApp } from "@/utils/whatsapp";
import { formatPaymentMethod } from "@/utils/payment-method";
import RouteEntryScreen from "@/components/courier-route/RouteEntryScreen";
import DeliverStopDialog, { type DeliverStopOrder } from "@/components/courier-route/DeliverStopDialog";
import {
  amountToSettle,
  hasCourierIdentity,
  loadCourierIdentity,
  saveCourierIdentity,
  type CourierIdentity,
} from "@/utils/courier-route-access";
import {
  Bike,
  MapPin,
  Phone,
  MessageCircle,
  Navigation,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ExternalLink,
  DollarSign,
  Coins,
  Store,
  ChevronRight,
  Loader2,
  Copy,
  Check,
  PackageCheck,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";

function formatOrderTime(dateStr?: string | Date | null): string {
  if (!dateStr) return "";
  try {
    const d = new Date(dateStr);
    return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

function formatStopFullAddress(order: {
  street?: string | null;
  number?: string | null;
  complement?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  state?: string | null;
}): string {
  const street = (order.street || "").trim();
  const number = (order.number || "").trim();
  const complement = (order.complement || "").trim();
  const neighborhood = (order.neighborhood || "").trim();
  const city = (order.city || "").trim();
  const state = (order.state || "").trim();

  const streetPart = [street, number].filter(Boolean).join(", ");
  const streetWithComplement = streetPart
    ? complement
      ? `${streetPart} (${complement})`
      : streetPart
    : complement;

  const cityState = [city, state].filter(Boolean).join(" - ");
  const localityPart = [neighborhood, cityState].filter(Boolean).join(", ");

  return [streetWithComplement, localityPart].filter(Boolean).join(" - ");
}

async function copyTextWithFallback(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback para navegadores mobile / contextos HTTP
    }
  }

  if (typeof document === "undefined") return false;
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  textarea.style.pointerEvents = "none";
  textarea.style.left = "-9999px";
  document.body.appendChild(textarea);
  try {
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return typeof document.execCommand === "function" && document.execCommand("copy");
  } catch {
    return false;
  } finally {
    document.body.removeChild(textarea);
  }
}

export default function PublicCourierRoutePage() {
  const { token } = useParams<{ token: string }>();
  const queryClient = useQueryClient();
  const [confirmStartOpen, setConfirmStartOpen] = useState(false);
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Nome e telefone salvos no celular (enviados nos headers da rota)
  const [identity, setIdentity] = useState<CourierIdentity>(() => loadCourierIdentity());
  const activeIdentity = hasCourierIdentity(identity) ? identity : null;
  const [entryError, setEntryError] = useState<string | null>(null);
  const [deliverTarget, setDeliverTarget] = useState<DeliverStopOrder | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyAddress = async (order: {
    id: string;
    street?: string | null;
    number?: string | null;
    complement?: string | null;
    neighborhood?: string | null;
    city?: string | null;
    state?: string | null;
  }) => {
    const fullAddress = formatStopFullAddress(order);
    if (!fullAddress) return;
    const ok = await copyTextWithFallback(fullAddress);
    if (ok) {
      setCopiedOrderId(order.id);
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => {
        setCopiedOrderId((current) => (current === order.id ? null : current));
      }, 2000);
    } else {
      toast.error("Não foi possível copiar o endereço");
    }
  };

  const { data: route, isLoading, error } = useQuery({
    queryKey: ["public-route", token, activeIdentity?.name || "", activeIdentity?.phone || ""],
    queryFn: () => couriersService.getPublicRoute(token!, activeIdentity),
    enabled: !!token,
    placeholderData: (previous) => previous,
    staleTime: 10_000,
    retry: 1,
  });

  const acceptMutation = useMutation({
    mutationFn: (nextIdentity: CourierIdentity) => couriersService.acceptPublicRoute(token!, nextIdentity),
    onSuccess: (data, nextIdentity) => {
      saveCourierIdentity(nextIdentity);
      setEntryError(null);
      setIdentity(nextIdentity);
      queryClient.invalidateQueries({ queryKey: ["public-route", token] });
      toast.success(data.resumed ? "Rota retomada neste celular." : "Rota aceita! Boa entrega.");
    },
    onError: (err: any) => {
      setEntryError(err?.message || "Não foi possível entrar na rota.");
      queryClient.invalidateQueries({ queryKey: ["public-route", token] });
    },
  });

  const deliverMutation = useMutation({
    mutationFn: (orderId: string) =>
      couriersService.deliverPublicRouteOrder(token!, activeIdentity, { orderId }),
    onSuccess: () => {
      toast.success("Entrega registrada!");
      setDeliverTarget(null);
      queryClient.invalidateQueries({ queryKey: ["public-route", token] });
    },
    onError: (err: any) => {
      toast.error(err?.message || "Erro ao registrar a entrega");
      if (err?.status === 403) {
        setDeliverTarget(null);
        queryClient.invalidateQueries({ queryKey: ["public-route", token] });
      }
    },
  });

  const startRouteMutation = useMutation({
    mutationFn: () => couriersService.startPublicRoute(token!, activeIdentity),
    onSuccess: (data) => {
      toast.success("Rota iniciada com sucesso!");
      queryClient.invalidateQueries({ queryKey: ["public-route", token] });
      setConfirmStartOpen(false);

      // Abre automaticamente o Maps na primeira etapa
      if (chunks.length > 0) {
        openExternalMapUrl(chunks[0].url);
      }
    },
    onError: (err: any) => {
      toast.error(err?.message || "Erro ao iniciar rota");
      if (err?.status === 403) {
        setConfirmStartOpen(false);
        queryClient.invalidateQueries({ queryKey: ["public-route", token] });
      }
    },
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <Loader2 className="w-10 h-10 animate-spin text-emerald-600 mb-3" />
        <p className="text-slate-600 font-medium text-sm">Carregando rota de entregas...</p>
      </div>
    );
  }

  if (error || !route) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 text-center">
        <div className="w-14 h-14 bg-red-100 text-red-600 rounded-full flex items-center justify-center mb-3">
          <AlertTriangle className="w-7 h-7" />
        </div>
        <h1 className="text-xl font-bold text-slate-800 mb-1">Rota não encontrada ou expirada</h1>
        <p className="text-slate-500 text-sm max-w-sm">
          Este link pode ter expirado (limite de 48 horas) ou foi digitado incorretamente.
        </p>
      </div>
    );
  }

  if (route.access === "PREVIEW") {
    return (
      <RouteEntryScreen
        route={route}
        initialIdentity={loadCourierIdentity()}
        isSubmitting={acceptMutation.isPending}
        errorMessage={entryError}
        onSubmit={(identity) => acceptMutation.mutate(identity)}
      />
    );
  }

  const orders = route.orders || [];
  const activeOrders = orders.filter((o: any) => o.status !== "CANCELLED");
  const deliveries: Record<string, { deliveredAt: string }> = route.deliveries || {};
  const toSettle = amountToSettle(activeOrders, deliveries);
  const deliveredCount = activeOrders.filter((o: any) => o.status === "COMPLETED").length;

  // Totais de cobrança
  let totalToCollect = 0;
  let totalChangeToTake = 0;
  let cashOrdersCount = 0;
  let cardOrdersCount = 0;

  activeOrders.forEach((o: any) => {
    if (o.paymentStatus !== "PAID") {
      totalToCollect += o.totalOrder || 0;
      const method = (o.paymentMethod || "").toLowerCase();
      if (method === "cash" || method === "dinheiro") {
        cashOrdersCount++;
        if (o.changeAmount && o.changeAmount > 0) {
          totalChangeToTake += o.changeAmount;
        }
      } else {
        cardOrdersCount++;
      }
    }
  });

  // Coordenadas / paradas para os chunks do Google Maps
  const stopsCoords = route.store?.stopsCoordinates || {};
  const stopsForChunks = activeOrders.map((o: any, idx: number) => {
    const coord = stopsCoords[o.id] || { lat: 0, lng: 0 };
    return {
      lat: coord.lat || 0,
      lng: coord.lng || 0,
      orderNumber: o.orderNumber,
      addressText: `${o.street}, ${o.number} - ${o.neighborhood}, ${o.city}`,
      placeId: coord.placeId,
      locationPrecision: coord.precision,
      manualCoordinates: coord.manual,
    };
  });

  // Origem da loja se disponível nas coordenadas salvas
  const originCoord = stopsCoords["__store__"] || null;
  const chunks = buildGoogleMapsRouteChunks(originCoord, stopsForChunks, route.returnToStore ?? false, 9);

  const isStarted = !!route.startedAt;
  const formattedStartedAt = route.startedAt
    ? new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date(route.startedAt))
    : null;

  const handleStartOrOpenRoute = () => {
    if (!isStarted) {
      setConfirmStartOpen(true);
    } else {
      // Já iniciada: abre direto o Maps da etapa 1
      if (chunks.length > 0) {
        openExternalMapUrl(chunks[0].url);
      }
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 pb-28">
      {/* Topo fixo com identidade */}
      <header className="bg-slate-900 text-white px-4 py-4 sticky top-0 z-20 shadow-md">
        <div className="max-w-xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold">
              <Bike className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs text-slate-400 font-medium">{route.store?.name || "Rota de Entrega"}</div>
              <div className="text-base font-bold text-white leading-tight">Olá, {route.courier?.name}</div>
            </div>
          </div>
          <Badge variant="outline" className="border-slate-700 text-slate-300 font-mono text-xs">
            {activeOrders.length} {activeOrders.length === 1 ? "parada" : "paradas"}
          </Badge>
        </div>
      </header>

      <main className="max-w-xl mx-auto p-4 space-y-4">
        {/* Card de Resumo Financeiro da Corrida */}
        <Card className="border-none shadow-sm bg-white overflow-hidden">
          <CardContent className="p-4 space-y-3">
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="bg-slate-50 border border-slate-100 rounded-lg p-2.5">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">Sua Taxa</span>
                <span className="text-lg font-black text-emerald-700">
                  R$ {route.amount.toFixed(2).replace(".", ",")}
                </span>
              </div>
              <div className="bg-slate-50 border border-slate-100 rounded-lg p-2.5">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">Cobrar na Rua</span>
                <span className="text-lg font-black text-amber-600">
                  R$ {totalToCollect.toFixed(2).replace(".", ",")}
                </span>
              </div>
            </div>

            {(totalChangeToTake > 0 || cardOrdersCount > 0 || cashOrdersCount > 0) && (
              <div className="bg-amber-50/70 border border-amber-200/60 rounded-lg p-3 text-xs text-amber-900 space-y-1">
                {totalChangeToTake > 0 && (
                  <div className="flex items-center justify-between font-bold text-amber-950">
                    <span className="flex items-center gap-1.5">
                      <Coins className="w-4 h-4 text-amber-600" /> Levar de troco:
                    </span>
                    <span>R$ {totalChangeToTake.toFixed(2).replace(".", ",")}</span>
                  </div>
                )}
                <div className="flex items-center justify-between text-slate-600 pt-0.5 text-[11px]">
                  <span>Formas de cobrança:</span>
                  <span>
                    {cashOrdersCount > 0 && `${cashOrdersCount} dinheiro`}
                    {cashOrdersCount > 0 && cardOrdersCount > 0 && " · "}
                    {cardOrdersCount > 0 && `${cardOrdersCount} maquininha`}
                    {cashOrdersCount === 0 && cardOrdersCount === 0 && "Todas pagas online"}
                  </span>
                </div>
              </div>
            )}

            {/* Botão Principal Iniciar Rota / Abrir GPS */}
            <div className="pt-1">
              <Button
                size="lg"
                className={`w-full font-bold text-base h-12 shadow-sm ${
                  isStarted
                    ? "bg-slate-900 hover:bg-slate-800 text-white"
                    : "bg-emerald-600 hover:bg-emerald-700 text-white"
                }`}
                onClick={handleStartOrOpenRoute}
                disabled={startRouteMutation.isPending}
              >
                {startRouteMutation.isPending ? (
                  <>
                    <Loader2 className="w-5 h-5 mr-2 animate-spin" /> Atualizando...
                  </>
                ) : isStarted ? (
                  <>
                    <CheckCircle2 className="w-5 h-5 mr-2 text-emerald-400" />
                    Rota iniciada às {formattedStartedAt} · Abrir Maps
                  </>
                ) : (
                  <>
                    <Navigation className="w-5 h-5 mr-2" />
                    Iniciar Rota e Abrir no Maps
                  </>
                )}
              </Button>
            </div>

            {/* Se houver mais de 1 chunk (>9 waypoints), exibir etapas divididas */}
            {chunks.length > 1 && (
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <span className="text-xs font-semibold text-slate-600 block">
                  Etapas do Trajeto (limite do Google Maps):
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {chunks.map((chunk) => (
                    <Button
                      key={chunk.chunkIndex}
                      variant="outline"
                      size="sm"
                      className="text-xs font-bold border-slate-300 text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                      onClick={() => openExternalMapUrl(chunk.url)}
                    >
                      <ExternalLink className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                      {chunk.label}
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Lista de Paradas na Ordem Exata */}
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600">
              Ordem das Entregas ({activeOrders.length})
            </h2>
            {route.returnToStore && (
              <span className="text-xs font-medium text-slate-500 flex items-center gap-1">
                <Store className="w-3.5 h-3.5" /> Retorna à loja no fim
              </span>
            )}
          </div>

          {activeOrders.map((order: any, idx: number) => {
            const letter = String.fromCharCode(65 + idx);
            const isPaid = order.paymentStatus === "PAID";
            const isCancelled = order.status === "CANCELLED";
            const isDispatched = order.status === "DISPATCHED";
            const isCompleted = order.status === "COMPLETED";

            const delivery = deliveries[order.id];
            const coord = stopsCoords[order.id] || { lat: 0, lng: 0 };
            const singleMapsUrl = buildSingleStopMapsUrl({
              lat: coord.lat,
              lng: coord.lng,
              addressText: `${order.street}, ${order.number} - ${order.neighborhood}, ${order.city}`,
              placeId: coord.placeId,
              locationPrecision: coord.precision,
              manualCoordinates: coord.manual,
            });
            const singleWazeUrl = buildSingleStopWazeUrl(coord.lat, coord.lng);

            return (
              <Card
                key={order.id}
                className={`border shadow-sm transition-all ${
                  isCancelled
                    ? "bg-slate-50/80 border-slate-200 opacity-60"
                    : isCompleted
                    ? "bg-emerald-50/30 border-emerald-200"
                    : "bg-white border-slate-200"
                }`}
              >
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 shrink-0 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-xs shadow-sm">
                        {letter}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-black text-slate-900 text-base">#{order.orderNumber}</span>
                          {order.createdAt && (
                            <span
                              className="text-[11px] font-medium text-slate-600 flex items-center gap-1 bg-slate-100/80 px-1.5 py-0.5 rounded border border-slate-200/60"
                              title="Horário do pedido"
                            >
                              <Clock className="w-3 h-3 text-slate-500" />
                              Pedido às {formatOrderTime(order.createdAt)}
                            </span>
                          )}
                          {isPaid ? (
                            <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 font-bold text-[10px] px-1.5 py-0 border-none">
                              PAGO
                            </Badge>
                          ) : (
                            <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 font-bold text-[10px] px-1.5 py-0 border-none">
                              COBRAR
                            </Badge>
                          )}
                          {isCancelled && (
                            <Badge variant="destructive" className="text-[10px] py-0 px-1.5">
                              CANCELADO
                            </Badge>
                          )}
                          {isCompleted && (
                            <Badge className="bg-emerald-600 text-white text-[10px] py-0 px-1.5">
                              ENTREGUE
                            </Badge>
                          )}
                        </div>
                        <div className={`text-xs font-semibold text-slate-700 ${isCompleted ? "line-through opacity-70" : ""}`}>
                          {order.customerName}
                        </div>
                      </div>
                    </div>

                    {order.customerPhone && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <a
                          href={`tel:${order.customerPhone}`}
                          className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 rounded-md transition-colors"
                          title="Ligar para o cliente"
                        >
                          <Phone className="w-3.5 h-3.5 text-slate-600" />
                          <span>Ligar</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => openWhatsApp(order.customerPhone)}
                          className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1.5 rounded-md transition-colors cursor-pointer"
                          title="Conversar no WhatsApp"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                          <span>WhatsApp</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Endereço */}
                  <div className="text-xs text-slate-600 bg-slate-50/80 p-2.5 rounded-md border border-slate-100 flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      <div className={`leading-snug min-w-0 ${isCompleted ? "line-through opacity-70" : ""}`}>
                        <span className="font-semibold text-slate-800 break-words">
                          {order.street}, {order.number}
                          {order.complement ? ` (${order.complement})` : ""}
                        </span>
                        <br />
                        <span className="break-words">
                          {order.neighborhood} - {order.city}
                        </span>
                        {coord.precision === "APPROXIMATE" && !coord.manual && (
                          <div className="mt-1 text-[10px] font-bold text-amber-700 flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" /> Número aproximado pelo mapa
                          </div>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyAddress(order)}
                      aria-label={copiedOrderId === order.id ? "Endereço copiado" : "Copiar endereço"}
                      title="Copiar endereço"
                      className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-[11px] font-semibold transition-colors ${
                        copiedOrderId === order.id
                          ? "bg-emerald-50 border-emerald-300 text-emerald-700"
                          : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100 active:bg-slate-200"
                      }`}
                    >
                      {copiedOrderId === order.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>Copiado!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Entregue: o que o motoboy informou */}
                  {isCompleted && delivery && (
                    <div className="flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800">
                      <PackageCheck className="w-3.5 h-3.5 shrink-0" />
                      Entregue às {formatOrderTime(delivery.deliveredAt)}
                    </div>
                  )}

                  {/* Detalhe de Pagamento / Troco */}
                  {!isPaid && !isCompleted && (
                    <div className="flex items-center justify-between bg-amber-50/80 border border-amber-200/80 rounded-md p-2 text-xs">
                      <div>
                        <span className="text-[10px] font-semibold text-amber-800 uppercase block">Forma</span>
                        <span className="font-bold text-slate-900">
                          {formatPaymentMethod(order.paymentMethod)}
                          {order.installments && order.installments > 1 ? ` (${order.installments}x)` : ""}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] font-semibold text-amber-800 uppercase block">Cobrar</span>
                        <span className="text-sm font-black text-amber-900">
                          R$ {order.totalOrder.toFixed(2).replace(".", ",")}
                        </span>
                      </div>
                      {order.changeAmount && order.changeAmount > 0 ? (
                        <div className="text-right pl-2 border-l border-amber-200">
                          <span className="text-[10px] font-semibold text-amber-800 uppercase block">Troco</span>
                          <span className="text-xs font-black text-emerald-700">
                            R$ {order.changeAmount.toFixed(2).replace(".", ",")}
                          </span>
                        </div>
                      ) : null}
                    </div>
                  )}

                  {/* Botões individuais Maps e Waze */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full text-xs font-bold border-slate-300 text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                      onClick={() => openExternalMapUrl(singleMapsUrl)}
                    >
                      <ExternalLink className="w-3.5 h-3.5 mr-1 text-emerald-600" /> Maps
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full text-xs font-bold border-slate-300 text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                      onClick={() => openExternalMapUrl(singleWazeUrl)}
                    >
                      <Navigation className="w-3.5 h-3.5 mr-1 text-sky-600" /> Waze
                    </Button>
                  </div>

                  {!isCompleted && !isCancelled && (
                    <Button
                      className="w-full h-11 font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
                      onClick={() => setDeliverTarget(order)}
                    >
                      <PackageCheck className="w-4 h-4 mr-1.5" /> Entregue
                    </Button>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </main>

      {/* Rodapé: quanto o motoboy tem para acertar com a loja */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur px-4 py-3 shadow-[0_-4px_12px_rgba(0,0,0,0.06)]">
        <div className="max-w-xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <Wallet className="w-4 h-4 text-amber-600" />
            <span>
              {deliveredCount} de {activeOrders.length} entregues
            </span>
          </div>
          <div className="text-right">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">A acertar com a loja</span>
            <span className="text-base font-black text-amber-700" data-testid="amount-to-settle">
              R$ {toSettle.toFixed(2).replace(".", ",")}
            </span>
          </div>
        </div>
      </div>

      <DeliverStopDialog
        order={deliverTarget}
        isSubmitting={deliverMutation.isPending}
        onClose={() => setDeliverTarget(null)}
        onConfirm={(orderId) => deliverMutation.mutate(orderId)}
      />

      {/* Modal de confirmação ao clicar em Iniciar Rota */}
      <Dialog open={confirmStartOpen} onOpenChange={setConfirmStartOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-slate-900">
              <Navigation className="w-5 h-5 text-emerald-600" /> Confirmar Saída para Entrega?
            </DialogTitle>
            <DialogDescription className="text-slate-600 text-sm">
              Ao confirmar, os pedidos desta rota serão marcados como <strong>"Saiu para entrega"</strong> na loja e o Google Maps será aberto no seu celular.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="gap-3 sm:gap-3 pt-2">
            <Button
              variant="outline"
              className="hover:bg-slate-100 hover:text-slate-900 border-slate-300 text-slate-700 font-semibold"
              onClick={() => setConfirmStartOpen(false)}
            >
              Voltar
            </Button>
            <Button
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
              onClick={() => startRouteMutation.mutate()}
              disabled={startRouteMutation.isPending}
            >
              {startRouteMutation.isPending ? "Iniciando..." : "Sim, iniciar corrida"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

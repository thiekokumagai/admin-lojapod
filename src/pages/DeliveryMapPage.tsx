import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import { GoogleMap, Marker, InfoWindow, DirectionsRenderer } from "@react-google-maps/api";
import { useOrders } from "@/hooks/useOrders";
import { useSettings } from "@/hooks/useSettings";
import { Loader2, MapPin, Send, Bike, ChevronUp, ChevronDown, RotateCcw, Share2, Pencil, XCircle } from "lucide-react";
import EditCourierRouteDialog from "@/components/courier-route/EditCourierRouteDialog";
import { Order } from "@/types/order";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import OrderDetailDrawer from "@/components/OrderDetailDrawer";
import { buildImageUrl } from "@/utils/image-url";
import { createStoreSocket } from "@/services/socket";
import { useQueryClient, useQuery, useMutation } from "@tanstack/react-query";
import { Courier, couriersService } from "@/services/couriers.service";
import {
  affectsCourierRoutes,
  analyzeRoute,
  buildCourierRouteUrl,
  buildGroupRouteShareMessage,
  buildRouteEntryUrl,
  shouldShowCancelledOnlyRoute,
} from "@/utils/courier-route";
import {
  buildMarkers,
  type Coords,
  inactiveOrderIds,
  isActiveDeliveryOrder,
  makeRefreshGate,
  pruneIdSet,
  pruneRoutes,
} from "@/utils/delivery-map";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatWhatsAppNumber, openWhatsApp, openWhatsAppShare } from "@/utils/whatsapp";
import { getStoreTimezone } from "@/utils/date-timezone";
import { isOrderPaid } from "@/utils/orderPaid";
import { formatPaymentMethod } from "@/utils/payment-method";

import {
  buildSingleStopMapsUrl,
  buildSingleStopWazeUrl,
  buildGoogleMapsRouteChunks,
} from "@/utils/delivery-maps-links";
import { useConfirm } from "@/components/page";

/** Opção "sem motoboy" do modal de envio (o Select não aceita valor vazio). */
const NO_COURIER = "none";

export function sortOrdersByProximity(
  orders: any[],
  origin: { lat: number; lng: number } | null
): any[] {
  if (!origin || orders.length <= 1) return orders;
  const remaining = [...orders];
  const sorted: any[] = [];
  let currentLoc = origin;

  while (remaining.length > 0) {
    let bestIdx = 0;
    let minDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = Math.pow(remaining[i].lat - currentLoc.lat, 2) + Math.pow(remaining[i].lng - currentLoc.lng, 2);
      if (d < minDist) {
        minDist = d;
        bestIdx = i;
      }
    }
    const [nextStop] = remaining.splice(bestIdx, 1);
    sorted.push(nextStop);
    currentLoc = { lat: nextStop.lat, lng: nextStop.lng };
  }
  return sorted;
}

const containerStyle = {
  width: "100%",
  height: "100%",
  borderRadius: "1rem",
};

// Default center
const defaultCenter = {
  lat: -23.55052,
  lng: -46.633308,
};

// Simple Geocoding cache to avoid hitting limits
const geocodeCache: Record<string, Coords> = {};

type RouteGroup = {
  id: number;
  directions: google.maps.DirectionsResult;
  optimizedOrders: (Order & { lat: number; lng: number })[];
  returnToStore?: boolean;
};

// Colors for multiple routes
const routeColors = ["#ef4444", "#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899", "#14b8a6"];

export default function DeliveryMapPage() {
  const { confirm, confirmDialog } = useConfirm();
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  // Só as coordenadas ficam guardadas (por id do pedido). Os marcadores saem da lista ATUAL de pedidos (ver `markers`),
  // então um pedido cancelado some na hora, sem esperar a geocodificação.
  const [coords, setCoords] = useState<Record<string, Coords>>({});
  const [geocoding, setGeocoding] = useState(false);
  const [routes, setRoutes] = useState<RouteGroup[]>([]);
  const routesRef = useRef<RouteGroup[]>(routes);
  routesRef.current = routes;
  const [selectedMarker, setSelectedMarker] = useState<(Order & { lat: number; lng: number }) | null>(null);
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(new Set());
  const [storeLocation, setStoreLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [customReturnToStore, setCustomReturnToStore] = useState<boolean | null>(null);

  const deleteTransactionMutation = useMutation({
    mutationFn: (txId: string) => couriersService.deleteTransaction(txId),
    onSuccess: () => {
      toast.success("Rota/Lançamento excluído com sucesso");
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["courier-route"] });
      queryClient.invalidateQueries({ queryKey: ["couriers"] });
    },
    // A API explica o motivo quando recusa (ex.: rota com pedido já enviado ou entregue)
    onError: (error: Error) => toast.error(error.message || "Erro ao excluir a rota")
  });

  // Rota já criada sendo alterada (incluir/tirar pedidos) e cancelamento da rota inteira
  const [editRouteTxId, setEditRouteTxId] = useState<string | null>(null);
  const cancelRouteMutation = useMutation({
    mutationFn: (txId: string) => couriersService.cancelRoute(txId),
    onSuccess: () => {
      toast.success("Rota cancelada. Os pedidos voltaram para o mapa e a taxa do motoboy foi apagada.");
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["courier-route"] });
      queryClient.invalidateQueries({ queryKey: ["couriers"] });
    },
    onError: (error: Error) => toast.error(error.message || "Não foi possível cancelar a rota"),
  });

  const [sendRouteModal, setSendRouteModal] = useState<{ open: boolean, routeId: number | null }>({ open: false, routeId: null });
  const [selectedCourierId, setSelectedCourierId] = useState<string>("");
  const [deliveryFee, setDeliveryFee] = useState<string>("");

  const { data: couriers } = useQuery({
    queryKey: ['couriers'],
    queryFn: () => couriersService.getCouriers()
  });

  const registerFeeMutation = useMutation({
    mutationFn: (data: {
      courierId?: string | null;
      amount: number;
      description: string;
      orderIds?: string[];
      returnToStore?: boolean;
      routeMetadata?: any;
    }) => couriersService.registerFee(data),
    onSuccess: (savedTx: any) => {
      toast.success("Taxa registrada e rota criada!");
      if (sendRouteModal.routeId) {
        setRoutes((prev) => prev.filter((r) => r.id !== sendRouteModal.routeId));
      }
      setSendRouteModal({ open: false, routeId: null });
      setDeliveryFee("");
      setSelectedCourierId("");
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["courier-route"] });
    },
    onError: (err: Error) => toast.error(err?.message || "Erro ao registrar taxa")
  });

  // Fetch a generous amount of recent orders to find the active ones
  const { data: ordersData, isLoading: isLoadingOrders } = useOrders("", "ALL", "", "", 1, 200);
  const { data: settings } = useSettings();
  const storeTimezone = getStoreTimezone(settings);
  const queryClient = useQueryClient();

  // Socket.io for Real-time Orders Update
  useEffect(() => {
    const socket = createStoreSocket();

    // Rede de segurança 1: o socket só avisa do que acontece enquanto está conectado. Ao RECONECTAR (queda de rede,
    // computador que dormiu) rebusca pedidos e rotas, senão um cancelamento perdido no meio nunca chegaria ao mapa.
    let connectedBefore = false;
    socket.on('connect', () => {
      console.log('Connected to websocket server for order updates');
      if (connectedBefore) {
        queryClient.invalidateQueries({ queryKey: ["orders"] });
        queryClient.invalidateQueries({ queryKey: ["courier-route"] });
      }
      connectedBefore = true;
    });

    socket.on('order.new', () => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
    });

    socket.on('order.updated', (order) => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      // status dos pedidos de cada rota (decide cartão de cancelados e "Excluir"): só se o pedido tem rota
      if (affectsCourierRoutes(order)) {
        queryClient.invalidateQueries({ queryKey: ["courier-route"] });
      }
      if (order && order.id) {
        queryClient.invalidateQueries({ queryKey: ["orders", order.id] });
      }
    });

    // Rede de segurança 2: ao voltar para a aba (ou para a janela), rebusca uma vez. Cobre cancelamento feito em outra
    // aba ou aparelho enquanto esta aba estava em segundo plano (o socket pode ter ficado parado). Sem intervalo/polling.
    const allowRefresh = makeRefreshGate(3000);
    const refreshOnFocus = () => {
      if (document.visibilityState === 'hidden' || !allowRefresh()) return;
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["courier-route"] });
    };
    document.addEventListener('visibilitychange', refreshOnFocus);
    window.addEventListener('focus', refreshOnFocus);

    return () => {
      document.removeEventListener('visibilitychange', refreshOnFocus);
      window.removeEventListener('focus', refreshOnFocus);
      socket.disconnect();
    };
  }, [queryClient]);

  const activeOrders = useMemo<Order[]>(() => {
    if (!ordersData?.data) return [];
    return (ordersData.data as Order[]).filter(isActiveDeliveryOrder);
  }, [ordersData]);

  // Pedidos que a lista mostra e que deixaram de ser parada (cancelado, enviado, concluído, retirada)
  const removedOrderIds = useMemo(() => inactiveOrderIds(ordersData?.data), [ordersData]);

  // Marcadores = pedidos ativos AGORA + coordenadas já descobertas. Cancelou => some na hora.
  const markers = useMemo(() => buildMarkers(activeOrders, coords), [activeOrders, coords]);

  useEffect(() => {
    if (!activeOrders.length) {
      // Era o bug: sem pedidos ativos o efeito saía sem limpar nada e o último marcador ficava no mapa
      setCoords((prev) => (Object.keys(prev).length > 0 ? {} : prev));
      setGeocoding(false);
      return;
    }
    if (!window.google?.maps) return;

    const geocoder = new window.google.maps.Geocoder();
    let isMounted = true;

    const geocodeOrders = async () => {
      setGeocoding(true);
      const newCoords: Record<string, Coords> = {};

      for (const order of activeOrders) {
        if (!isMounted) break;
        const addressStr = `${order.street}, ${order.number} - ${order.neighborhood}, ${order.city} - ${order.state}, ${order.cep}, Brasil`;

        if (geocodeCache[addressStr]) {
          newCoords[order.id] = geocodeCache[addressStr];
          continue;
        }

        try {
          const result = await new Promise<google.maps.GeocoderResult[]>((resolve, reject) => {
            geocoder.geocode(
              {
                address: addressStr,
                componentRestrictions: { country: "BR" },
                region: "BR",
              },
              (results, status) => {
                if (status === "OK" && results) {
                  resolve(results);
                } else {
                  reject(status);
                }
              }
            );
          });

          if (result && result.length > 0) {
            const first = result[0];
            const location = first.geometry.location;
            const precision = first.geometry.location_type as any;
            const placeId = first.place_id || null;
            const found: Coords = {
              lat: location.lat(),
              lng: location.lng(),
              placeId,
              precision,
            };
            geocodeCache[addressStr] = found;
            newCoords[order.id] = found;
          }
          
          await new Promise((r) => setTimeout(r, 300));
        } catch (error) {
          console.error("Geocoding error for address: ", addressStr, error);
        }
      }

      if (isMounted) {
        setCoords(newCoords);
        // Do not auto-select everything on refresh to allow multi-routes easily
        if (routes.length === 0 && selectedOrderIds.size === 0) {
          setSelectedOrderIds(new Set(Object.keys(newCoords)));
        }
        setGeocoding(false);
      }
    };

    geocodeOrders();

    return () => {
      isMounted = false;
    };
  }, [activeOrders]); // purposefully excluded routes/selectedOrderIds to avoid refetch loops

  // Pedido que deixou de ser parada (cancelado etc.) também sai do que o usuário estava montando:
  // seleção, janela de informações do marcador e rotas ainda não salvas (o trajeto é recalculado sem a parada).
  useEffect(() => {
    if (removedOrderIds.size === 0) return;
    setSelectedOrderIds((prev) => pruneIdSet(prev, removedOrderIds));
    setSelectedMarker((prev) => (prev && removedOrderIds.has(prev.id) ? null : prev));

    const pruned = pruneRoutes(routesRef.current, removedOrderIds);
    if (!pruned.changed) return;
    setRoutes(pruned.routes);
    const numbers = pruned.removedStops.map((s) => (s.orderNumber ? `#${s.orderNumber}` : "pedido")).join(", ");
    toast.info(`Pedido ${numbers} saiu do mapa (cancelado ou não está mais pendente) e foi tirado da rota em montagem.`);

    pruned.changedRouteIds.forEach(async (routeId) => {
      const route = pruned.routes.find((r) => r.id === routeId);
      if (!route || !window.google?.maps) return;
      try {
        const directions = await fetchDirectionsForManualOrder(route.optimizedOrders, route.returnToStore ?? false);
        setRoutes((prev) => prev.map((r) => (r.id === routeId ? { ...r, directions } : r)));
      } catch {
        toast.error(`Não foi possível recalcular o trajeto da rota ${routeId}. Use "Reotimizar" para refazer.`);
      }
    });
  }, [removedOrderIds]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!settings || !window.google?.maps) return;
    
    let addressStr = "";
    if (settings.street && settings.city) {
      addressStr = `${settings.street}, ${settings.number || ""} - ${settings.neighborhood || ""}, ${settings.city} - ${settings.state || ""}, ${settings.cep || ""}`;
    } else if (settings.deliveryOriginCep) {
      addressStr = settings.deliveryOriginCep;
    } else if (settings.cep) {
      addressStr = settings.cep;
    } else if (settings.city) {
      addressStr = `${settings.city} - ${settings.state || "SP"}, Brasil`;
    } else {
      return;
    }

    if (geocodeCache[addressStr]) {
      setStoreLocation({ lat: geocodeCache[addressStr].lat, lng: geocodeCache[addressStr].lng });
      return;
    }

    const geocoder = new window.google.maps.Geocoder();
    geocoder.geocode(
      {
        address: addressStr,
        componentRestrictions: { country: "BR" },
        region: "BR",
      },
      (results, status) => {
        if (status === "OK" && results && results.length > 0) {
          const first = results[0];
          const coords: Coords = {
            lat: first.geometry.location.lat(),
            lng: first.geometry.location.lng(),
            placeId: first.place_id || null,
            precision: first.geometry.location_type as any,
          };
          geocodeCache[addressStr] = coords;
          setStoreLocation({ lat: coords.lat, lng: coords.lng });
        }
      }
    );
  }, [settings, window.__googleMapsLoaded]);

  const routedOrderIds = useMemo(() => new Set(routes.flatMap(r => r.optimizedOrders.map(o => o.id))), [routes]);
  
  // Pedidos CANCELADOS que já estavam numa rota: não são parada (sem marcador no mapa), mas continuam
  // aparecendo na rota atribuída, marcados como "Cancelado", em vez de sumir.
  const cancelledByTx = useMemo(() => {
    const groups: Record<string, Order[]> = {};
    (ordersData?.data ?? []).forEach((o) => {
      const txId = (o as any).courierTransactionId as string | null | undefined;
      if (o.status === "CANCELLED" && txId) {
        if (!groups[txId]) groups[txId] = [];
        groups[txId].push(o);
      }
    });
    return groups;
  }, [ordersData]);

  // O mapa só enxerga PENDING/CONFIRMED dos últimos 200 pedidos. Para saber se uma rota tem pedido DISPATCHED/COMPLETED
  // (motoboy já saiu) pedimos à API só as rotas que aparecem aqui (GET /couriers/routes?ids=...), com os pedidos de
  // cada uma — sem o histórico inteiro do motoboy. Só lançamento de taxa (FEE) volta; PAYMENT nunca entra.
  const routeTxIds = useMemo(() => {
    const ids = new Set<string>(Object.keys(cancelledByTx));
    markers.forEach((m) => {
      const txId = (m as any).courierTransactionId as string | null | undefined;
      if (txId) ids.add(txId);
    });
    return Array.from(ids).sort();
  }, [markers, cancelledByTx]);

  const { data: routeRows } = useQuery({
    queryKey: ["courier-route", routeTxIds.join(",")],
    queryFn: () => couriersService.getRoutes(routeTxIds),
    enabled: routeTxIds.length > 0,
    staleTime: 15_000,
  });

  const routeInfoByTx = useMemo(() => {
    const map: Record<string, { orders: { id: string; orderNumber: number; status?: string }[]; courierId: string | null; courierName: string | null; amount: number; publicToken?: string | null; routeMetadata?: any }> = {};
    (routeRows ?? []).forEach((r) => {
      map[r.id] = { orders: r.orders, courierId: r.courierId ?? null, courierName: r.courierName, amount: Number(r.amount) || 0, publicToken: r.publicToken, routeMetadata: r.routeMetadata };
    });
    return map;
  }, [routeRows]);

  // Assigned orders grouped by courierTransactionId
  const assignedRoutes = useMemo(() => {
    const groups: Record<string, typeof markers> = {};
    markers.forEach(m => {
      if (m.courierTransactionId) {
        if (!groups[m.courierTransactionId]) groups[m.courierTransactionId] = [];
        groups[m.courierTransactionId].push(m);
      }
    });
    const txIds = Array.from(new Set([...Object.keys(groups), ...Object.keys(cancelledByTx)]));
    return txIds.flatMap((txId) => {
      const info = routeInfoByTx[txId];
      // Segue a ordem gravada na rota (a mesma que o motoboy vê); sobras vão no fim
      const savedIds: string[] = Array.isArray(info?.routeMetadata?.orderIds) ? info.routeMetadata.orderIds : [];
      const rawOrders = groups[txId] ?? [];
      const rank = (id: string) => {
        const i = savedIds.indexOf(id);
        return i === -1 ? Number.MAX_SAFE_INTEGER : i;
      };
      const orders = savedIds.length > 0 ? [...rawOrders].sort((x, y) => rank(x.id) - rank(y.id)) : rawOrders;
      const cancelled = cancelledByTx[txId] ?? [];
      const analysis = analyzeRoute(info?.orders);
      // Rota só com cancelados: só aparece se TODOS os pedidos dela forem conhecidos e estiverem cancelados.
      // Se tem pedido DISPATCHED/COMPLETED, ou se não deu para saber, não mostra cartão órfão (a tela do motoboy cobre).
      if (orders.length === 0 && !shouldShowCancelledOnlyRoute(analysis)) return [];
      return [{
        txId,
        orders,
        cancelled,
        analysis,
        publicToken: info?.publicToken || null,
        routeMetadata: info?.routeMetadata || null,
        courierId: info?.courierId ?? null,
        amount: info?.amount ?? 0,
        courierName:
          info?.courierName ||
          (orders[0] as any)?.courier?.name ||
          (cancelled[0] as any)?.courier?.name ||
          null,
      }];
    });
  }, [markers, cancelledByTx, routeInfoByTx]);

  const assignedOrderIds = useMemo(() => new Set(markers.filter(m => !!m.courierTransactionId).map(m => m.id)), [markers]);

  const availableMarkers = useMemo(() => markers.filter(m => !routedOrderIds.has(m.id) && !assignedOrderIds.has(m.id)), [markers, routedOrderIds, assignedOrderIds]);

  const selectedMarkersList = useMemo(
    () => availableMarkers.filter(m => selectedOrderIds.has(m.id)),
    [availableMarkers, selectedOrderIds]
  );

  const hasCollectionRequired = useMemo(() => {
    const targetOrders = selectedMarkersList.length > 0 ? selectedMarkersList : availableMarkers;
    if (targetOrders.length === 0) return false;
    // Dinheiro, cartão na maquininha, Pix na maquininha etc. precisam de cobrança
    return targetOrders.some(m => !isOrderPaid(m));
  }, [selectedMarkersList, availableMarkers]);

  const effectiveReturnToStore = customReturnToStore !== null ? customReturnToStore : hasCollectionRequired;

  const calculateDirectionsPromise = (
    origin: google.maps.LatLngLiteral,
    destination: google.maps.LatLngLiteral,
    waypoints: google.maps.DirectionsWaypoint[],
    optimizeWaypoints: boolean
  ): Promise<google.maps.DirectionsResult> => {
    return new Promise((resolve, reject) => {
      const directionsService = new window.google.maps.DirectionsService();
      directionsService.route(
        {
          origin,
          destination,
          waypoints,
          optimizeWaypoints,
          travelMode: window.google.maps.TravelMode.DRIVING,
        },
        (result, status) => {
          if (status === window.google.maps.DirectionsStatus.OK && result) {
            resolve(result);
          } else {
            reject(new Error(`Directions status: ${status}`));
          }
        }
      );
    });
  };

  const calculateOptimizedRouteData = async (
    selectedMarkers: (Order & { lat: number; lng: number })[],
    forceReturnToStore?: boolean
  ): Promise<{ directions: google.maps.DirectionsResult; optimizedOrders: (Order & { lat: number; lng: number })[]; returnToStore: boolean }> => {
    if (selectedMarkers.length === 0) throw new Error("Nenhum pedido selecionado");

    const ordersNeedCollection = selectedMarkers.some(m => !isOrderPaid(m));

    const requiresReturn = forceReturnToStore !== undefined
      ? forceReturnToStore
      : (customReturnToStore !== null ? customReturnToStore : ordersNeedCollection);

    let origin: google.maps.LatLngLiteral;
    let destination: google.maps.LatLngLiteral;
    let waypoints: google.maps.DirectionsWaypoint[] = [];

    if (storeLocation) {
      origin = storeLocation;
      if (requiresReturn) {
        destination = storeLocation;
        waypoints = selectedMarkers.map(m => ({ location: { lat: m.lat, lng: m.lng }, stopover: true }));
      } else {
        if (selectedMarkers.length === 1) {
          destination = { lat: selectedMarkers[0].lat, lng: selectedMarkers[0].lng };
          waypoints = [];
        } else {
          let furthestMarker = selectedMarkers[0];
          let maxDist = -1;
          selectedMarkers.forEach(m => {
            const dist = Math.pow(m.lat - storeLocation.lat, 2) + Math.pow(m.lng - storeLocation.lng, 2);
            if (dist > maxDist) { maxDist = dist; furthestMarker = m; }
          });
          destination = { lat: furthestMarker.lat, lng: furthestMarker.lng };
          waypoints = selectedMarkers.filter(m => m.id !== furthestMarker.id).map(m => ({
            location: { lat: m.lat, lng: m.lng },
            stopover: true,
          }));
        }
      }
    } else {
      if (selectedMarkers.length === 1) {
        origin = { lat: selectedMarkers[0].lat, lng: selectedMarkers[0].lng };
        destination = { lat: selectedMarkers[0].lat, lng: selectedMarkers[0].lng };
        waypoints = [];
      } else {
        origin = { lat: selectedMarkers[0].lat, lng: selectedMarkers[0].lng };
        destination = { lat: selectedMarkers[selectedMarkers.length - 1].lat, lng: selectedMarkers[selectedMarkers.length - 1].lng };
        waypoints = selectedMarkers.slice(1, -1).map(m => ({
          location: { lat: m.lat, lng: m.lng },
          stopover: true,
        }));
      }
    }

    const result = await calculateDirectionsPromise(origin, destination, waypoints, true);
    const order = result.routes[0]?.waypoint_order || [];
    let optimizedOrders: (Order & { lat: number; lng: number })[] = [];

    if (storeLocation) {
      if (requiresReturn) {
        optimizedOrders = order.map((idx: number) => selectedMarkers[idx]);
      } else {
        if (selectedMarkers.length === 1) {
          optimizedOrders = [selectedMarkers[0]];
        } else {
          let furthestMarker = selectedMarkers[0];
          let maxDist = -1;
          selectedMarkers.forEach(m => {
            const dist = Math.pow(m.lat - storeLocation.lat, 2) + Math.pow(m.lng - storeLocation.lng, 2);
            if (dist > maxDist) { maxDist = dist; furthestMarker = m; }
          });
          const otherMarkers = selectedMarkers.filter(m => m.id !== furthestMarker.id);
          optimizedOrders = [...order.map((idx: number) => otherMarkers[idx]), furthestMarker];
        }
      }
    } else {
      if (selectedMarkers.length === 1) {
        optimizedOrders = [selectedMarkers[0]];
      } else {
        const waypointsArr = selectedMarkers.slice(1, -1);
        optimizedOrders = [selectedMarkers[0], ...order.map((idx: number) => waypointsArr[idx]), selectedMarkers[selectedMarkers.length - 1]];
      }
    }

    return { directions: result, optimizedOrders, returnToStore: requiresReturn };
  };

  const fetchDirectionsForManualOrder = async (
    orders: (Order & { lat: number; lng: number })[],
    returnToStore: boolean
  ): Promise<google.maps.DirectionsResult> => {
    let origin: google.maps.LatLngLiteral;
    let destination: google.maps.LatLngLiteral;
    let waypoints: google.maps.DirectionsWaypoint[] = [];

    if (storeLocation) {
      origin = storeLocation;
      if (returnToStore) {
        destination = storeLocation;
        waypoints = orders.map(o => ({ location: { lat: o.lat, lng: o.lng }, stopover: true }));
      } else {
        const last = orders[orders.length - 1];
        destination = { lat: last.lat, lng: last.lng };
        waypoints = orders.slice(0, -1).map(o => ({ location: { lat: o.lat, lng: o.lng }, stopover: true }));
      }
    } else {
      origin = { lat: orders[0].lat, lng: orders[0].lng };
      destination = { lat: orders[orders.length - 1].lat, lng: orders[orders.length - 1].lng };
      waypoints = orders.slice(1, -1).map(o => ({ location: { lat: o.lat, lng: o.lng }, stopover: true }));
    }

    return calculateDirectionsPromise(origin, destination, waypoints, false);
  };

  const handleCalculateRoute = useCallback(async () => {
    const selectedMarkers = availableMarkers.filter(m => selectedOrderIds.has(m.id));
    if (!window.google?.maps || selectedMarkers.length < 1) return;

    try {
      const res = await calculateOptimizedRouteData(selectedMarkers, effectiveReturnToStore);
      setRoutes(prev => [...prev, {
        id: prev.length > 0 ? Math.max(...prev.map(r => r.id)) + 1 : 1,
        directions: res.directions,
        optimizedOrders: res.optimizedOrders,
        returnToStore: res.returnToStore
      }]);
      setSelectedOrderIds(new Set());
      setCustomReturnToStore(null);
      toast.success(`Rota criada com ${res.optimizedOrders.length} paradas otimizadas!`);
    } catch (err: any) {
      console.error("Erro ao calcular rota:", err);
      toast.error("Falha ao calcular rota pelo Google Maps.");
    }
  }, [availableMarkers, selectedOrderIds, storeLocation, effectiveReturnToStore]);

  const handleMoveStop = async (routeId: number, fromIndex: number, toIndex: number) => {
    const route = routes.find(r => r.id === routeId);
    if (!route || toIndex < 0 || toIndex >= route.optimizedOrders.length) return;

    // Troca a ordem na hora, sobre o estado mais recente (evita cliques seguidos
    // se sobrescreverem enquanto o Google recalcula o trajeto)
    let newOrders: typeof route.optimizedOrders = [];
    setRoutes(prev => prev.map(r => {
      if (r.id !== routeId) return r;
      const list = [...r.optimizedOrders];
      if (fromIndex < 0 || fromIndex >= list.length || toIndex < 0 || toIndex >= list.length) {
        newOrders = list;
        return r;
      }
      const [moved] = list.splice(fromIndex, 1);
      list.splice(toIndex, 0, moved);
      newOrders = list;
      return { ...r, optimizedOrders: list };
    }));

    try {
      const newDirections = await fetchDirectionsForManualOrder(newOrders, route.returnToStore ?? false);
      // Só aplica o trajeto se a ordem não mudou de novo nesse meio tempo
      setRoutes(prev => prev.map(r => {
        if (r.id !== routeId) return r;
        const same = r.optimizedOrders.length === newOrders.length && r.optimizedOrders.every((o, i) => o.id === newOrders[i].id);
        return same ? { ...r, directions: newDirections } : r;
      }));
    } catch (err) {
      console.error("Error updating route directions:", err);
    }
  };

  const handleToggleReturnToStore = async (routeId: number) => {
    const route = routes.find(r => r.id === routeId);
    if (!route) return;
    const newReturnToStore = !route.returnToStore;

    try {
      const newDirections = await fetchDirectionsForManualOrder(route.optimizedOrders, newReturnToStore);
      setRoutes(prev => prev.map(r => r.id === routeId ? {
        ...r,
        directions: newDirections,
        returnToStore: newReturnToStore
      } : r));
      toast.success(newReturnToStore ? "Rota configurada para retornar à loja" : "Rota configurada para encerrar na última entrega");
    } catch (err) {
      toast.error("Não foi possível recalcular a rota.");
    }
  };

  const handleReoptimizeRoute = async (routeId: number) => {
    const route = routes.find(r => r.id === routeId);
    if (!route || route.optimizedOrders.length <= 1) return;

    try {
      const res = await calculateOptimizedRouteData(route.optimizedOrders, route.returnToStore);
      setRoutes(prev => prev.map(r => r.id === routeId ? {
        ...r,
        directions: res.directions,
        optimizedOrders: res.optimizedOrders,
        returnToStore: res.returnToStore
      } : r));
      toast.success("Ordem reotimizada pelo menor trajeto!");
    } catch (err) {
      toast.error("Não foi possível reotimizar a rota.");
    }
  };

  const toggleOrderSelection = (id: string) => {
    const newSet = new Set(selectedOrderIds);
    if (newSet.has(id)) {
      newSet.delete(id);
    } else {
      newSet.add(id);
    }
    setSelectedOrderIds(newSet);
  };

  const toggleAllOrders = () => {
    if (selectedOrderIds.size === availableMarkers.length) {
      setSelectedOrderIds(new Set());
    } else {
      setSelectedOrderIds(new Set(availableMarkers.map(m => m.id)));
    }
  };

  if (!window.__googleMapsLoaded) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-3 bg-white/40 border border-slate-200/50 rounded-2xl">
        <Loader2 className="h-10 w-10 animate-spin text-violet-600" />
        <p className="text-sm font-semibold text-slate-500">Aguardando o carregamento do Google Maps...</p>
      </div>
    );
  }

  const mapCenter = storeLocation || (markers.length > 0 ? { lat: markers[0].lat, lng: markers[0].lng } : defaultCenter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-extrabold text-slate-800 tracking-tight flex items-center gap-2">
            <span>Mapa de Entregas</span>
          </h1>
          <p className="text-sm text-slate-500 font-medium">
            Agrupe pedidos em rotas e otimize as entregas.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/financeiro/atual/acerto-motoboy">
            <Button
              variant="outline"
              className="rounded-xl h-11 px-4 font-bold shadow-sm border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              <Bike className="mr-2 h-4 w-4 text-primary" />
              Acertar motoboys
            </Button>
          </Link>
          {storeLocation && (
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 bg-white px-3 py-2.5 rounded-xl border border-slate-200 shadow-sm cursor-pointer hover:bg-slate-50 transition-colors select-none">
              <Checkbox
                checked={effectiveReturnToStore}
                onCheckedChange={(val) => setCustomReturnToStore(!!val)}
              />
              <span>🔄 Retornar à loja ao finalizar</span>
              {selectedMarkersList.length > 0 && (
                <span className={`text-xs font-bold px-1.5 py-0.5 rounded ${
                  hasCollectionRequired 
                    ? "bg-amber-100 text-amber-800" 
                    : "bg-emerald-100 text-emerald-800"
                }`}>
                  {hasCollectionRequired ? "Cobrança pendente" : "Só PIX / Pago"}
                </span>
              )}
            </label>
          )}
          {routes.length > 0 && (
            <Button
              variant="outline"
              className="rounded-xl h-11 px-4 font-bold shadow-sm"
              onClick={() => { setRoutes([]); setSelectedOrderIds(new Set(markers.map(m => m.id))); setCustomReturnToStore(null); }}
            >
              Limpar Todas
            </Button>
          )}
          <Button
            className="rounded-xl h-11 px-5 font-bold shadow-sm bg-blue-600 hover:bg-blue-700 text-white"
            onClick={handleCalculateRoute}
            disabled={selectedOrderIds.size < 1}
          >
            <MapPin className="mr-2 h-4 w-4" />
            Criar Rota {routes.length + 1}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 lg:h-[calc(100vh-180px)]">
        {/* Sidebar List */}
        <div className="lg:col-span-1 bg-white/70 backdrop-blur-md p-4 rounded-2xl border border-slate-200/60 shadow-sm flex flex-col h-[65vh] min-h-[380px] lg:h-full lg:min-h-0 overflow-hidden">
          <ScrollArea className="flex-1 pr-3">
            <div className="space-y-4 pb-4">
              
              {routes.map((route, routeIndex) => {
                const color = routeColors[routeIndex % routeColors.length];
                return (
                  <div key={route.id} className="mb-6 p-3 rounded-xl border border-slate-200 bg-white/95 shadow-sm">
                    <div className="flex items-center justify-between mb-2 pb-2 border-b border-slate-100">
                      <div className="flex items-center gap-1.5">
                        <h4 className="text-sm font-extrabold uppercase tracking-wider" style={{ color }}>Rota {route.id}</h4>
                        <span className="text-xs font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                          {route.optimizedOrders.length} {route.optimizedOrders.length === 1 ? 'parada' : 'paradas'}
                        </span>
                      </div>
                      <div className="flex gap-1 items-center">
                        <Button variant="ghost" size="sm" className="h-6 text-indigo-600 hover:text-indigo-700 px-2 text-xs font-bold" onClick={() => {
                          const fee = route.optimizedOrders.reduce((acc, o) => acc + (Number(o.freight) || 0), 0);
                          setDeliveryFee(fee > 0 ? fee.toString() : "");
                          
                          let defaultCourier = "";
                          if (couriers && couriers.filter(c => c.isActive).length === 1) {
                            defaultCourier = couriers.filter(c => c.isActive)[0].id;
                          }
                          setSelectedCourierId(defaultCourier);
                          setSendRouteModal({ open: true, routeId: route.id });
                        }}>
                          <Send className="w-3 h-3 mr-1" /> Enviar
                        </Button>
                        <Button variant="ghost" size="sm" className="h-6 text-red-500 hover:text-red-600 px-1.5 text-xs font-bold" onClick={() => {
                          setRoutes(routes.filter(r => r.id !== route.id));
                        }}>Excluir</Button>
                      </div>
                    </div>

                    {/* Controles de Otimização e Retorno da Rota */}
                    <div className="flex items-center justify-between gap-1 mb-2.5 pb-2 border-b border-slate-100">
                      <button
                        type="button"
                        onClick={() => handleToggleReturnToStore(route.id)}
                        className={`text-xs font-bold px-2 py-1 rounded transition-colors flex items-center gap-1 ${
                          route.returnToStore
                            ? "bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                        title="Clique para alternar entre rota que retorna à loja ou encerra na última entrega"
                      >
                        {route.returnToStore ? "🔄 Retorna à Loja" : "🏁 Fim no Cliente"}
                      </button>

                      {route.optimizedOrders.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleReoptimizeRoute(route.id)}
                          className="text-xs font-bold text-amber-700 hover:text-amber-800 bg-amber-50 hover:bg-amber-100 px-2 py-1 rounded transition-colors flex items-center gap-1"
                          title="Restaurar a ordem com menor tempo/distância calculada pelo Google"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Reotimizar</span>
                        </button>
                      )}
                    </div>

                    <div className="space-y-2">
                      {route.optimizedOrders.map((marker, index) => (
                        <div key={marker.id} className="flex flex-col p-2.5 rounded-lg border bg-white shadow-xs cursor-pointer hover:border-slate-300 transition-colors" style={{ borderLeftWidth: '4px', borderLeftColor: color }} onClick={() => setSelectedMarker(marker)}>
                          <div className="flex justify-between items-center mb-1">
                            <span className="text-xs font-bold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded uppercase tracking-wider">
                              Parada {index + 1} - {String.fromCharCode(65 + index)}
                            </span>
                            
                            {/* Botoes de Subir / Descer Parada */}
                            <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={index === 0}
                                onClick={() => handleMoveStop(route.id, index, index - 1)}
                                className="h-5 w-5 p-0 text-slate-500 hover:text-slate-800 disabled:opacity-20"
                                title="Mover parada para cima"
                              >
                                <ChevronUp className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={index === route.optimizedOrders.length - 1}
                                onClick={() => handleMoveStop(route.id, index, index + 1)}
                                className="h-5 w-5 p-0 text-slate-500 hover:text-slate-800 disabled:opacity-20"
                                title="Mover parada para baixo"
                              >
                                <ChevronDown className="w-3.5 h-3.5" />
                              </Button>
                            </div>

                            <span className="text-xs font-mono font-bold text-slate-500">#{marker.orderNumber}</span>
                          </div>
                          <p className="text-sm font-bold text-slate-800 leading-tight">{marker.customerName}</p>
                          <p className="text-xs uppercase font-bold mt-0.5" style={{ color: isOrderPaid(marker) ? "#10b981" : "#f59e0b" }}>
                            {marker.paymentStatus === 'PAID' ? 'PAGO' : formatPaymentMethod(marker.paymentMethod)}
                          </p>
                          <p className="text-xs text-slate-500 mt-1 line-clamp-1 leading-snug">
                            {marker.street}, {marker.number} - {marker.neighborhood}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}

              {/* Rotas já salvas/atribuídas */}
              {assignedRoutes.map((ar, i) => {
                const color = "#94a3b8"; // cinza para rotas já salvas
                return (
                  <div key={ar.txId} className="mb-6 opacity-80">
                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 mb-3 border-b border-slate-100 pb-2">
                      <h4 className={`min-w-0 text-sm font-extrabold uppercase tracking-wider ${!ar.courierId && !ar.courierName ? "text-amber-600" : "text-slate-500"}`}>
                        {ar.courierName ? `Atribuída: ${ar.courierName}` : "Aguardando motoboy"}
                      </h4>
                      <div className="flex flex-wrap gap-1">
                        <Button variant="ghost" size="sm" disabled={ar.orders.length === 0} className="h-6 text-blue-500 hover:text-blue-600 px-2 text-xs font-bold" onClick={() => {
                          const isOpenRoute = !ar.courierId && !ar.courierName;
                          // Grupo: link de entrada (nome e telefone). Motoboy já atribuído: abre direto na rota.
                          const routeUrl = isOpenRoute
                            ? buildRouteEntryUrl(window.location.origin, ar.publicToken)
                            : buildCourierRouteUrl(window.location.origin, ar.publicToken);
                          if (isOpenRoute) {
                            if (!routeUrl) {
                              toast.error("Link da rota indisponível para compartilhar");
                              return;
                            }
                            const wppText = buildGroupRouteShareMessage({
                              stopsCount: ar.orders.length,
                              neighborhoods: ar.orders.map((o: any) => o.neighborhood),
                              feeAmount: ar.amount,
                              routeUrl,
                            });
                            openWhatsAppShare(wppText);
                            return;
                          }
                          const courier = couriers?.find(c => (ar.courierId && c.id === ar.courierId) || c.name === ar.courierName);
                          if (!courier) {
                            toast.error("Motoboy não encontrado para reenviar mensagem");
                            return;
                          }
                          
                          // Respeita a ordem salva em routeMetadata.orderIds se existir, senão usa ordenação
                          const savedOrderIds: string[] = ar.routeMetadata?.orderIds || [];
                          let sortedOrders = [...ar.orders];
                          if (savedOrderIds.length > 0) {
                            const orderMap = new Map(ar.orders.map(o => [o.id, o]));
                            const ordered: any[] = [];
                            savedOrderIds.forEach(id => {
                              const found = orderMap.get(id);
                              if (found) {
                                ordered.push(found);
                                orderMap.delete(id);
                              }
                            });
                            orderMap.forEach(o => ordered.push(o));
                            sortedOrders = ordered;
                          } else {
                            sortedOrders = sortOrdersByProximity(ar.orders, storeLocation);
                          }

                          let wppText = `*ROTA DE ENTREGAS (Reenvio)*\n`;
                          wppText += `Motoboy: ${courier.name}\n`;
                          wppText += `Total de Entregas: ${sortedOrders.length} paradas\n`;

                          let totalCobrar = 0;
                          let totalTroco = 0;
                          let countDinheiro = 0;
                          let countMaquininha = 0;

                          sortedOrders.forEach((o: any) => {
                            if (o.paymentStatus !== "PAID") {
                              totalCobrar += Number(o.totalOrder) || 0;
                              const method = (o.paymentMethod || "").toLowerCase();
                              if (method === "cash" || method === "dinheiro") {
                                countDinheiro++;
                                const change = Number((o as any).changeAmount) || 0;
                                if (change > 0) totalTroco += change;
                              } else {
                                countMaquininha++;
                              }
                            }
                          });

                          if (totalCobrar > 0) {
                            wppText += `Cobrar na Rua: R$ ${totalCobrar.toFixed(2).replace('.', ',')}`;
                            const formas: string[] = [];
                            if (countDinheiro > 0) formas.push(`${countDinheiro} dinheiro`);
                            if (countMaquininha > 0) formas.push(`${countMaquininha} maquininha`);
                            if (formas.length > 0) wppText += ` (${formas.join(' · ')})`;
                            wppText += `\n`;
                          }
                          if (totalTroco > 0) {
                            wppText += `Troco a Levar: R$ ${totalTroco.toFixed(2).replace('.', ',')}\n`;
                          }

                          if (routeUrl) {
                            wppText += `\n*Abrir rota completa:*\n${routeUrl}\n`;
                          } else {
                            // Fallback se não tiver publicToken antigo
                            sortedOrders.forEach((o: any, i: number) => {
                              wppText += `\n*PARADA ${i + 1} - ${String.fromCharCode(65 + i)}*\n`;
                              wppText += `- Pedido: #${o.orderNumber}\n`;
                              wppText += `- Cliente: ${o.customerName}\n`;
                              wppText += `- Endereço: ${o.street}, ${o.number} - ${o.neighborhood}, ${o.city}\n`;
                            });
                          }

                          openWhatsApp(courier.phone, wppText);
                        }}>
                          {!ar.courierId && !ar.courierName ? (
                            <><Share2 className="w-3 h-3 mr-1" /> Compartilhar</>
                          ) : (
                            <><Send className="w-3 h-3 mr-1" /> Reenviar</>
                          )}
                        </Button>
                        {ar.analysis.canDelete ? (
                          <Button variant="ghost" size="sm" className="h-6 text-red-500 hover:text-red-600 px-2 text-xs font-bold" onClick={async () => {
                            if (await confirm({ title: "Excluir esta rota e o lançamento do motoboy?", confirmLabel: "Excluir", destructive: true })) {
                              deleteTransactionMutation.mutate(ar.txId);
                            }
                          }}>Excluir</Button>
                        ) : (
                          <>
                            {/* Incluir/tirar pedidos; quem já saiu ou foi entregue fica travado (a API confere) */}
                            {ar.analysis.known && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 px-2 text-xs font-bold text-slate-600 hover:text-slate-800 md:h-6"
                                onClick={() => setEditRouteTxId(ar.txId)}
                              >
                                <Pencil className="mr-1 h-3 w-3" /> Alterar
                              </Button>
                            )}
                            {ar.analysis.known && !ar.analysis.started ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={cancelRouteMutation.isPending}
                                className="h-8 px-2 text-xs font-bold text-red-500 hover:text-red-600 md:h-6"
                                onClick={async () => {
                                  if (
                                    (await confirm({ title: "Cancelar esta rota?", description: "Os pedidos voltam livres para o mapa e a taxa do motoboy é apagada. Avise o motoboy: o link dele deixa de funcionar.", confirmLabel: "Cancelar rota", cancelLabel: "Voltar", destructive: true }))
                                  ) {
                                    cancelRouteMutation.mutate(ar.txId);
                                  }
                                }}
                              >
                                <XCircle className="mr-1 h-3 w-3" /> Cancelar rota
                              </Button>
                            ) : ar.analysis.started ? (
                              // Motoboy já saiu/entregou: cancelar tiraria a taxa de quem já trabalhou.
                              <span className="px-2 text-xs font-semibold text-slate-500" title="Há pedido já enviado ou entregue nesta rota">
                                Em andamento: ver em Motoboys
                              </span>
                            ) : null}
                          </>
                        )}
                      </div>
                    </div>
                    <div className="space-y-2">
                      {ar.orders.map((marker, index) => (
                        <div key={marker.id} className="flex flex-col p-3 rounded-lg border bg-slate-50 shadow-sm cursor-pointer" style={{ borderLeftWidth: '4px', borderLeftColor: color }} onClick={() => setSelectedMarker(marker)}>
                          <div className="flex justify-between items-center mb-1">
                            <span className="text-xs font-bold text-slate-500 bg-slate-200 px-1.5 py-0.5 rounded uppercase tracking-wider">Salva - {index + 1}</span>
                            <span className="text-xs font-mono font-bold text-slate-500">#{marker.orderNumber}</span>
                          </div>
                          <p className="text-sm font-bold text-slate-600 leading-tight">{marker.customerName}</p>
                          <p className="text-xs uppercase font-bold mt-1 text-slate-500">
                            {marker.paymentStatus === 'PAID' ? 'PAGO' : formatPaymentMethod(marker.paymentMethod)}
                          </p>
                        </div>
                      ))}
                      {ar.cancelled.map((order) => (
                        <div key={order.id} data-testid="cancelled-stop" className="flex flex-col p-3 rounded-lg border border-rose-200 bg-rose-50 shadow-sm" style={{ borderLeftWidth: '4px', borderLeftColor: '#e11d48' }}>
                          <div className="flex justify-between items-center mb-1">
                            <span className="text-xs font-extrabold text-rose-700 bg-rose-100 px-1.5 py-0.5 rounded uppercase tracking-wider">Cancelado</span>
                            <span className="text-xs font-mono font-bold text-rose-400">#{order.orderNumber}</span>
                          </div>
                          <p className="text-sm font-bold text-rose-700 leading-tight line-through">{order.customerName}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}

              <div>
                <div className="flex items-center justify-between mb-3 border-b border-slate-100 pb-2">
                  <h4 className="text-sm font-extrabold text-slate-700 uppercase tracking-wider">
                    {routes.length > 0 ? "Fora das Rotas" : "Pedidos Pendentes"}
                  </h4>
                  {availableMarkers.length > 0 && (
                    <Button variant="ghost" size="sm" onClick={toggleAllOrders} className="text-xs font-bold h-6 uppercase text-blue-600">
                      {selectedOrderIds.size === availableMarkers.length ? "Desmarcar Todos" : "Selecionar Todos"}
                    </Button>
                  )}
                </div>
                <div className="space-y-3">
                  {availableMarkers.length === 0 && (
                    <p className="text-sm text-slate-500 text-center py-4 bg-slate-50 rounded-lg">Nenhum pedido pendente.</p>
                  )}
                  {availableMarkers.map((marker) => (
                    <div key={marker.id} className="flex items-start space-x-3 p-3 rounded-lg border border-slate-200 bg-white shadow-sm hover:border-violet-300 transition-colors cursor-pointer" onClick={() => toggleOrderSelection(marker.id)}>
                      <Checkbox 
                        checked={selectedOrderIds.has(marker.id)} 
                        onCheckedChange={() => toggleOrderSelection(marker.id)}
                        className="mt-1"
                        onClick={(e) => e.stopPropagation()}
                      />
                      <div className="flex-1">
                        <div className="flex justify-between items-start">
                           <p className="text-sm font-bold text-slate-800 leading-tight">#{marker.orderNumber} - {marker.customerName}</p>
                           <span className="text-xs uppercase font-bold" style={{ color: isOrderPaid(marker) ? "#10b981" : "#f59e0b" }}>
                             {marker.paymentStatus === 'PAID' ? 'PAGO' : formatPaymentMethod(marker.paymentMethod)}
                           </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-snug">
                          {marker.street}, {marker.number} - {marker.neighborhood}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

            </div>
          </ScrollArea>
        </div>

        {/* Map */}
        <div className="lg:col-span-3 bg-white/70 backdrop-blur-md p-2 md:p-4 rounded-2xl border border-slate-200/60 shadow-sm relative h-[400px] lg:h-full">
          {(isLoadingOrders || geocoding) && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-white/60 backdrop-blur-[2px] rounded-2xl">
             <Loader2 className="h-10 w-10 animate-spin text-violet-600" />
             <p className="text-sm font-bold text-slate-700 mt-2">
               {isLoadingOrders ? "Buscando pedidos..." : "Localizando endereços no mapa..."}
             </p>
          </div>
        )}
        
        <GoogleMap
          mapContainerStyle={containerStyle}
          center={mapCenter}
          zoom={14}
          options={{
            disableDefaultUI: false,
            zoomControl: true,
          }}
        >
          {routes.map((route, i) => (
            <DirectionsRenderer
              key={route.id}
              directions={route.directions}
              options={{
                suppressMarkers: true,
                polylineOptions: {
                  strokeColor: routeColors[i % routeColors.length],
                  strokeWeight: 5,
                  strokeOpacity: 0.8
                }
              }}
            />
          ))}

          {/* Render custom markers for routed orders so Parada 1 is 'A', Parada 2 is 'B', etc. */}
          {routes.map((route, i) => {
            const color = routeColors[i % routeColors.length];
            return route.optimizedOrders.map((marker, index) => (
              <Marker
                key={`route-${route.id}-marker-${marker.id}`}
                position={{ lat: marker.lat, lng: marker.lng }}
                onClick={() => setSelectedMarker(marker)}
                icon={{
                  path: window.google.maps.SymbolPath.CIRCLE,
                  scale: 14,
                  fillColor: color,
                  fillOpacity: 1,
                  strokeColor: "white",
                  strokeWeight: 2,
                }}
                label={{
                  text: String.fromCharCode(65 + index), // 0 -> 'A', 1 -> 'B', ...
                  color: "white",
                  fontWeight: "bold",
                  fontSize: "12px",
                }}
              zIndex={200 + i}
            />
          ));
        })}

        {assignedRoutes.map((ar) => (
          ar.orders.map((marker) => (
            <Marker
              key={`assigned-${marker.id}`}
              position={{ lat: marker.lat, lng: marker.lng }}
              onClick={() => setSelectedMarker(marker)}
              icon={{
                path: window.google.maps.SymbolPath.CIRCLE,
                scale: 10,
                fillColor: "#94a3b8",
                fillOpacity: 1,
                strokeColor: "white",
                strokeWeight: 2,
              }}
              zIndex={150}
            />
          ))
        ))}

        {storeLocation && (
            <Marker
              position={storeLocation}
              icon={settings?.logoUrl ? {
                url: buildImageUrl(settings.logoUrl),
                scaledSize: new window.google.maps.Size(40, 40),
                origin: new window.google.maps.Point(0, 0),
                anchor: new window.google.maps.Point(20, 20),
              } : {
                path: window.google.maps.SymbolPath.CIRCLE,
                scale: 12,
                fillColor: "#4f46e5",
                fillOpacity: 1,
                strokeColor: "white",
                strokeWeight: 3,
              }}
              label={{
                text: "LOJA",
                color: settings?.logoUrl ? "#1e293b" : "white",
                fontWeight: "bold",
                fontSize: "10px",
                className: settings?.logoUrl 
                  ? "mt-12 bg-white px-1.5 py-0.5 rounded shadow-md border border-slate-200" 
                  : "mt-8 bg-indigo-600 px-1 rounded",
              }}
              zIndex={999}
            />
          )}

          {availableMarkers.map((marker) => {
            const isSelected = selectedOrderIds.has(marker.id);
            const isApproximate = marker.precision === "APPROXIMATE" && !marker.manual;
            return (
              <Marker
                key={marker.id}
                position={{ lat: marker.lat, lng: marker.lng }}
                draggable={true}
                onDragEnd={(e) => {
                  if (e.latLng) {
                    const newLat = e.latLng.lat();
                    const newLng = e.latLng.lng();
                    setCoords((prev) => ({
                      ...prev,
                      [marker.id]: {
                        ...prev[marker.id],
                        lat: newLat,
                        lng: newLng,
                        manual: true,
                        precision: "MANUAL",
                      },
                    }));
                    toast.success(`Localização ajustada manualmente para o pedido #${marker.orderNumber}`);
                  }
                }}
                onClick={() => setSelectedMarker(marker)}
                opacity={isSelected ? 1 : 0.85}
                icon={
                  isApproximate
                    ? {
                        path: window.google?.maps?.SymbolPath?.BACKWARD_CLOSED_ARROW || 0,
                        scale: 6,
                        fillColor: "#eab308",
                        fillOpacity: 1,
                        strokeColor: "#854d0e",
                        strokeWeight: 1.5,
                      }
                    : undefined
                }
                label={{
                  text: marker.orderNumber.toString(),
                  color: isApproximate ? "#713f12" : isSelected ? "white" : "#ffe4e6",
                  fontWeight: "bold",
                  fontSize: "12px",
                }}
              />
            );
          })}

          {selectedMarker && (
            <InfoWindow
              position={{ lat: selectedMarker.lat, lng: selectedMarker.lng }}
              onCloseClick={() => setSelectedMarker(null)}
            >
              <div className="p-2 max-w-[200px] text-slate-800">
                <div className="font-bold text-sm mb-1">Pedido #{selectedMarker.orderNumber}</div>
                <div className="text-xs mb-1 font-semibold">{selectedMarker.customerName}</div>
                <div className="text-xs uppercase font-bold text-slate-500 mb-1">Pagamento: {formatPaymentMethod(selectedMarker.paymentMethod)}</div>
                <div className="text-xs text-slate-500 mb-2 leading-snug">
                  {selectedMarker.street}, {selectedMarker.number}<br/>
                  {selectedMarker.neighborhood} - {selectedMarker.city}
                </div>
                {selectedMarker.precision === "APPROXIMATE" && !selectedMarker.manual && (
                  <div className="text-xs bg-amber-50 text-amber-800 p-1 rounded font-semibold mb-2 border border-amber-200">
                    Localização aproximada. Você pode arrastar o pino no mapa para ajustar.
                  </div>
                )}
                {selectedMarker.manual && (
                  <div className="text-xs bg-emerald-50 text-emerald-800 p-1 rounded font-semibold mb-2 border border-emerald-200">
                    Posição ajustada manualmente no mapa.
                  </div>
                )}
                <Button 
                  size="sm" 
                  className="w-full h-8 text-xs font-bold" 
                  onClick={() => setSelectedOrderId(selectedMarker.id)}
                >
                  Ver Detalhes
                </Button>
              </div>
            </InfoWindow>
          )}
        </GoogleMap>
      </div>
      </div>

      <OrderDetailDrawer 
        orderId={selectedOrderId} 
        isOpen={!!selectedOrderId} 
        onClose={() => setSelectedOrderId(null)}
      />

      <EditCourierRouteDialog
        route={(() => {
          const ar = editRouteTxId ? assignedRoutes.find((r) => r.txId === editRouteTxId) : null;
          if (!ar) return null;
          // Lista completa da API (inclui quem já saiu); nome e bairro vêm do mapa quando o pedido aparece nele.
          const known = new Map<string, Order>([...ar.orders, ...ar.cancelled].map((o) => [o.id, o as Order]));
          // Na ordem gravada da rota (a que o motoboy vê); a API lista por número do pedido
          const savedIds: string[] = Array.isArray(ar.routeMetadata?.orderIds) ? ar.routeMetadata.orderIds : [];
          const rank = (id: string) => {
            const i = savedIds.indexOf(id);
            return i === -1 ? Number.MAX_SAFE_INTEGER : i;
          };
          const orders = [...(routeInfoByTx[ar.txId]?.orders ?? ar.orders)].sort((x, y) => rank(x.id) - rank(y.id)).map((o) => ({
            id: o.id,
            orderNumber: o.orderNumber,
            status: o.status ?? known.get(o.id)?.status ?? null,
            customerName: known.get(o.id)?.customerName ?? null,
            neighborhood: known.get(o.id)?.neighborhood ?? null,
          }));
          return { txId: ar.txId, courierName: ar.courierName, orders };
        })()}
        availableOrders={availableMarkers.map((m) => ({
          id: m.id,
          orderNumber: m.orderNumber,
          status: m.status,
          customerName: m.customerName,
          neighborhood: m.neighborhood,
        }))}
        coordinatesFor={(orderId) => {
          const c = coords[orderId];
          return c
            ? { lat: c.lat, lng: c.lng, placeId: c.placeId || null, precision: c.precision || "APPROXIMATE", manual: !!c.manual }
            : null;
        }}
        onOpenChange={(open) => {
          if (!open) setEditRouteTxId(null);
        }}
      />

      <Dialog open={sendRouteModal.open} onOpenChange={(val) => setSendRouteModal({ open: val, routeId: sendRouteModal.routeId })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Enviar Rota para Motoboy</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div>
              <label className="text-sm font-semibold mb-1 block">Valor da Entrega (Taxa para o Motoboy)</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground font-medium">R$</span>
                <Input
                  type="text"
                  inputMode="decimal"
                  value={deliveryFee !== "" ? new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(deliveryFee)) : ""} 
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, "");
                    setDeliveryFee(digits ? (Number(digits) / 100).toString() : "");
                  }} 
                  className="pl-9"
                  placeholder="0,00"
                />
              </div>
            </div>
            <div>
              <label className="text-sm font-semibold mb-1 block">Selecione o Motoboy</label>
              {/* Sem motoboy = compartilhar a rota; o Select não aceita valor vazio, por isso o "none" */}
              <Select
                value={selectedCourierId || NO_COURIER}
                onValueChange={(v) => setSelectedCourierId(v === NO_COURIER ? "" : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione um motoboy" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_COURIER}>Sem motoboy</SelectItem>
                  {couriers?.filter(c => c.isActive).map(c => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {/* Um botão só: com motoboy envia e registra a taxa; sem motoboy compartilha a rota */}
            {selectedCourierId ? (
            <Button
              className="w-full bg-indigo-600 hover:bg-indigo-700"
              disabled={!selectedCourierId || !deliveryFee || registerFeeMutation.isPending}
              onClick={() => {
                if (!selectedCourierId || !deliveryFee) return;
                const route = routes.find(r => r.id === sendRouteModal.routeId);
                if (!route) return;

                const courier = couriers?.find(c => c.id === selectedCourierId);
                if (!courier) return;

                // Montar resumo enxuto para WhatsApp
                const totalStops = route.optimizedOrders.length;
                let totalCobrar = 0;
                let totalTroco = 0;
                let countDinheiro = 0;
                let countMaquininha = 0;

                route.optimizedOrders.forEach((o) => {
                  if (o.paymentStatus !== "PAID") {
                    totalCobrar += Number(o.totalOrder) || 0;
                    const method = (o.paymentMethod || "").toLowerCase();
                    if (method === "cash" || method === "dinheiro") {
                      countDinheiro++;
                      const change = Number((o as any).changeAmount) || 0;
                      if (change > 0) totalTroco += change;
                    } else {
                      countMaquininha++;
                    }
                  }
                });

                // Coletar coordenadas salvas de cada parada para persistir
                const stopsCoordinates: Record<string, any> = {};
                route.optimizedOrders.forEach((o) => {
                  const c = coords[o.id];
                  if (c) {
                    stopsCoordinates[o.id] = {
                      lat: c.lat,
                      lng: c.lng,
                      placeId: c.placeId || null,
                      precision: c.precision || "APPROXIMATE",
                      manual: !!c.manual,
                    };
                  }
                });
                if (storeLocation) {
                  stopsCoordinates["__store__"] = {
                    lat: storeLocation.lat,
                    lng: storeLocation.lng,
                  };
                }

                // 2. Registrar no Backend e depois abrir WhatsApp com o publicToken retornado
                registerFeeMutation.mutate({
                  courierId: selectedCourierId,
                  amount: parseFloat(deliveryFee.replace(',', '.')),
                  description: `Taxa Rota ${route.id} (${route.optimizedOrders.length} paradas)`,
                  orderIds: route.optimizedOrders.map(o => o.id),
                  returnToStore: !!(route.returnToStore ?? customReturnToStore ?? hasCollectionRequired),
                  routeMetadata: {
                    stopsCoordinates,
                  },
                }, {
                  onSuccess: (savedTx: any) => {
                    const token = savedTx?.publicToken;
                    // Motoboy já escolhido: o link abre direto na rota, sem formulário.
                    const routeUrl = buildCourierRouteUrl(window.location.origin, token);

                    let wppText = `*ROTA DE ENTREGAS*\n`;
                    wppText += `Motoboy: ${courier.name}\n`;
                    wppText += `Total de Entregas: ${totalStops} paradas\n`;
                    if (deliveryFee) {
                      wppText += `Taxa da Corrida: R$ ${Number(deliveryFee).toFixed(2).replace('.', ',')}\n`;
                    }
                    if (totalCobrar > 0) {
                      wppText += `Cobrar na Rua: R$ ${totalCobrar.toFixed(2).replace('.', ',')}`;
                      const formas: string[] = [];
                      if (countDinheiro > 0) formas.push(`${countDinheiro} dinheiro`);
                      if (countMaquininha > 0) formas.push(`${countMaquininha} maquininha`);
                      if (formas.length > 0) wppText += ` (${formas.join(' · ')})`;
                      wppText += `\n`;
                    }
                    if (totalTroco > 0) {
                      wppText += `Troco a Levar: R$ ${totalTroco.toFixed(2).replace('.', ',')}\n`;
                    }
                    if (routeUrl) {
                      wppText += `\n*Abrir rota completa:*\n${routeUrl}\n`;
                    }

                    openWhatsApp(courier.phone, wppText);
                  }
                });
              }}
            >
              {registerFeeMutation.isPending ? "Registrando..." : (
                <><Bike className="w-4 h-4 mr-2" /> Enviar Rota e Registrar Taxa</>
              )}
            </Button>
            ) : (
            <Button
              type="button"
              variant="outline"
              className="w-full border-emerald-300 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
              disabled={!deliveryFee || Number(deliveryFee) <= 0 || registerFeeMutation.isPending}
              onClick={() => {
                if (!deliveryFee) return;
                const route = routes.find(r => r.id === sendRouteModal.routeId);
                if (!route) return;

                const stopsCoordinates: Record<string, any> = {};
                route.optimizedOrders.forEach((o) => {
                  const c = coords[o.id];
                  if (c) {
                    stopsCoordinates[o.id] = {
                      lat: c.lat,
                      lng: c.lng,
                      placeId: c.placeId || null,
                      precision: c.precision || "APPROXIMATE",
                      manual: !!c.manual,
                    };
                  }
                });
                if (storeLocation) {
                  stopsCoordinates["__store__"] = {
                    lat: storeLocation.lat,
                    lng: storeLocation.lng,
                  };
                }

                const feeNumber = parseFloat(deliveryFee.replace(',', '.'));
                registerFeeMutation.mutate({
                  courierId: null,
                  amount: feeNumber,
                  description: `Taxa Rota ${route.id} (${route.optimizedOrders.length} paradas)`,
                  orderIds: route.optimizedOrders.map(o => o.id),
                  returnToStore: !!(route.returnToStore ?? customReturnToStore ?? hasCollectionRequired),
                  routeMetadata: {
                    stopsCoordinates,
                  },
                }, {
                  onSuccess: (savedTx: any) => {
                    const token = savedTx?.publicToken;
                    // Rota do grupo: link de entrada (nome e telefone) que depois abre a rota.
                    const routeUrl = buildRouteEntryUrl(window.location.origin, token);
                    const wppText = buildGroupRouteShareMessage({
                      stopsCount: route.optimizedOrders.length,
                      neighborhoods: route.optimizedOrders.map((o) => o.neighborhood),
                      feeAmount: feeNumber,
                      routeUrl,
                    });
                    openWhatsAppShare(wppText);
                  },
                });
              }}
            >
              <Share2 className="w-4 h-4 mr-2" /> Compartilhar rota
            </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
      {confirmDialog}
    </div>
  );
}

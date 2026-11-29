export type LocationPrecision = "ROOFTOP" | "RANGE_INTERPOLATED" | "GEOMETRIC_CENTER" | "APPROXIMATE" | "MANUAL";

export interface LatLng {
  lat: number;
  lng: number;
}

export interface RouteStopInput {
  id?: string;
  orderNumber?: number;
  lat: number;
  lng: number;
  addressText?: string;
  placeId?: string | null;
  locationPrecision?: LocationPrecision;
  manualCoordinates?: boolean;
}

export interface RouteChunk {
  chunkIndex: number;
  totalChunks: number;
  label: string;
  stopsCount: number;
  url: string;
  startStopIndex: number;
  endStopIndex: number;
}

/**
 * Monta a URL de parada única no Google Maps.
 * - Se manualCoordinates for true: usa lat,lng manual.
 * - Se ROOFTOP com placeId: usa destination=<endereço>&destination_place_id=<placeId>
 * - Se APPROXIMATE / GEOMETRIC_CENTER com addressText: usa o endereço textual formatado
 * - Fallback: destination=lat,lng
 */
export function buildSingleStopMapsUrl(stop: {
  lat: number;
  lng: number;
  addressText?: string;
  placeId?: string | null;
  locationPrecision?: LocationPrecision;
  manualCoordinates?: boolean;
}): string {
  if (stop.manualCoordinates) {
    return `https://www.google.com/maps/dir/?api=1&destination=${stop.lat},${stop.lng}&travelmode=driving`;
  }

  if (stop.locationPrecision === "ROOFTOP" && stop.placeId) {
    const dest = stop.addressText ? encodeURIComponent(stop.addressText) : `${stop.lat},${stop.lng}`;
    return `https://www.google.com/maps/dir/?api=1&destination=${dest}&destination_place_id=${encodeURIComponent(stop.placeId)}&travelmode=driving`;
  }

  if ((stop.locationPrecision === "APPROXIMATE" || stop.locationPrecision === "GEOMETRIC_CENTER") && stop.addressText) {
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(stop.addressText)}&travelmode=driving`;
  }

  return `https://www.google.com/maps/dir/?api=1&destination=${stop.lat},${stop.lng}&travelmode=driving`;
}

/**
 * Monta a URL de parada única no Waze.
 */
export function buildSingleStopWazeUrl(lat: number, lng: number): string {
  return `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`;
}

/**
 * Helper para formatar ponto no Google Maps (origem, destino ou waypoint).
 */
function formatMapPoint(point: LatLng): string {
  return `${point.lat},${point.lng}`;
}

/**
 * Fatiamento em etapas de até 9 waypoints intermediários (máximo suportado pelo app Google Maps no celular).
 * Conecta o fim de cada etapa ao início da próxima.
 */
export function buildGoogleMapsRouteChunks(
  origin: LatLng | null,
  stops: RouteStopInput[],
  returnToStore = false,
  maxWaypointsPerChunk = 9
): RouteChunk[] {
  if (!stops || stops.length === 0) return [];

  // Se tiver até (maxWaypointsPerChunk + 1) paradas e não volta pra loja, cabe em 1 chunk
  // (ex: 10 paradas = 9 waypoints + 1 destino).
  // Se volta pra loja, a volta é o destino, então cabe até maxWaypointsPerChunk paradas.
  const stopsPerChunk = returnToStore ? maxWaypointsPerChunk : maxWaypointsPerChunk + 1;

  const chunks: RouteChunk[] = [];
  const totalStops = stops.length;
  let currentIndex = 0;
  let chunkNumber = 1;

  while (currentIndex < totalStops) {
    const chunkStops = stops.slice(currentIndex, currentIndex + stopsPerChunk);
    const isFirstChunk = chunkNumber === 1;
    const isLastChunk = currentIndex + stopsPerChunk >= totalStops;

    // Origem do chunk:
    // Se for o 1º chunk, é a loja (se fornecida) ou a 1ª parada
    // Se for chunk seguinte, é a última parada do chunk anterior
    let chunkOrigin: LatLng;
    let actualStops: RouteStopInput[];

    if (isFirstChunk) {
      if (origin) {
        chunkOrigin = origin;
        actualStops = chunkStops;
      } else {
        chunkOrigin = { lat: chunkStops[0].lat, lng: chunkStops[0].lng };
        actualStops = chunkStops.slice(1);
      }
    } else {
      const prevStop = stops[currentIndex - 1];
      chunkOrigin = { lat: prevStop.lat, lng: prevStop.lng };
      actualStops = chunkStops;
    }

    let destinationPoint: string;
    let waypointPoints: string[];

    if (isLastChunk && returnToStore && origin) {
      destinationPoint = formatMapPoint(origin);
      waypointPoints = actualStops.map((s) => formatMapPoint(s));
    } else {
      if (actualStops.length === 0) {
        destinationPoint = formatMapPoint(chunkOrigin);
        waypointPoints = [];
      } else {
        const lastInChunk = actualStops[actualStops.length - 1];
        destinationPoint = formatMapPoint(lastInChunk);
        waypointPoints = actualStops.slice(0, -1).map((s) => formatMapPoint(s));
      }
    }

    let url = `https://www.google.com/maps/dir/?api=1&origin=${formatMapPoint(chunkOrigin)}&destination=${destinationPoint}&travelmode=driving`;
    if (waypointPoints.length > 0) {
      url += `&waypoints=${waypointPoints.map((wp) => encodeURIComponent(wp)).join("%7C")}`;
    }

    const startNum = currentIndex + 1;
    const endNum = Math.min(currentIndex + chunkStops.length, totalStops);

    chunks.push({
      chunkIndex: chunkNumber - 1,
      totalChunks: 1, // ajustado logo abaixo
      label: totalStops <= stopsPerChunk && !returnToStore ? "Rota Completa" : `Etapa ${chunkNumber} (${startNum}–${endNum})`,
      stopsCount: chunkStops.length,
      url,
      startStopIndex: startNum,
      endStopIndex: endNum,
    });

    currentIndex += chunkStops.length;
    chunkNumber++;
  }

  // Atualizar totalChunks em cada item
  chunks.forEach((c) => {
    c.totalChunks = chunks.length;
    if (chunks.length === 1 && !c.label.startsWith("Etapa")) {
      c.label = "Rota Completa no Maps";
    }
  });

  return chunks;
}

/**
 * Detecta se o acesso está ocorrendo em dispositivo móvel.
 */
export function isMobileDevice(userAgent?: string): boolean {
  const ua = userAgent ?? (typeof navigator !== "undefined" ? navigator.userAgent : "");
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
}

/**
 * Abre links externos de navegação (Google Maps / Waze).
 * No mobile, navega na mesma aba para evitar uma aba em branco parada ao voltar do app nativo.
 * No desktop, abre em nova aba.
 */
export function openExternalMapUrl(url: string): void {
  if (!url) return;
  if (isMobileDevice()) {
    window.location.assign(url);
  } else {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

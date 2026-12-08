/**
 * Links de navegação (Google Maps / Waze) da rota do motoboy, sem API paga e sem chave.
 *
 * O Google Maps recebe o endereço completo em texto ("rua, número - bairro, cidade - UF, Brasil", sem CEP).
 * As coordenadas da rota vêm do geocoder do painel e muitas vezes são só o centro da rua ou do bairro
 * (APPROXIMATE): mandar esse lat,lng leva o motoboy ao lugar errado. Coordenada só vai quando a loja
 * fixou o pino à mão (manualCoordinates). Complemento e referência ficam fora: confundem a busca.
 */

export interface LatLng {
  lat: number;
  lng: number;
}

export interface StopAddress {
  street?: string | null;
  number?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  state?: string | null;
}

export interface MapStop {
  /** Endereço já pronto para o Maps (use formatMapsAddress). */
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
  /** Pino fixado à mão pela loja: a coordenada é a melhor informação. */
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

const clean = (value?: string | null) => (value ?? "").replace(/\s+/g, " ").trim();

/** "Rua X, 50 - Centro, Cidade - UF, Brasil" (sem CEP; pula o que estiver vazio). */
export function formatMapsAddress(a: StopAddress): string {
  const streetPart = [clean(a.street), clean(a.number)].filter(Boolean).join(", ");
  const cityPart = [clean(a.city), clean(a.state).toUpperCase()].filter(Boolean).join(" - ");
  const localPart = [clean(a.neighborhood), cityPart].filter(Boolean).join(", ");
  const head = [streetPart, localPart].filter(Boolean).join(" - ");
  return head ? `${head}, Brasil` : "";
}

const hasCoords = (s: MapStop) =>
  Number.isFinite(s.lat) && Number.isFinite(s.lng) && !(s.lat === 0 && s.lng === 0);

/** Ponto para o Maps: pino manual > endereço em texto > coordenada do geocoder (último recurso). */
export function toMapPoint(stop: MapStop): string {
  if (stop.manualCoordinates && hasCoords(stop)) return `${stop.lat},${stop.lng}`;
  const address = clean(stop.address);
  if (address) return address;
  return hasCoords(stop) ? `${stop.lat},${stop.lng}` : "";
}

function buildDirUrl(origin: string, destination: string, waypoints: string[]): string {
  let url = "https://www.google.com/maps/dir/?api=1";
  if (origin) url += `&origin=${encodeURIComponent(origin)}`;
  url += `&destination=${encodeURIComponent(destination)}`;
  if (waypoints.length > 0) url += `&waypoints=${encodeURIComponent(waypoints.join("|"))}`;
  return `${url}&travelmode=driving`;
}

/** Só esta parada, saindo de onde o motoboy está. */
export function buildSingleStopMapsUrl(stop: MapStop): string {
  const point = toMapPoint(stop);
  return point ? buildDirUrl("", point, []) : "";
}

export function buildSingleStopWazeUrl(stop: MapStop): string {
  if (stop.manualCoordinates && hasCoords(stop)) {
    return `https://waze.com/ul?ll=${stop.lat},${stop.lng}&navigate=yes`;
  }
  const address = clean(stop.address);
  if (address) return `https://waze.com/ul?q=${encodeURIComponent(address)}&navigate=yes`;
  return hasCoords(stop) ? `https://waze.com/ul?ll=${stop.lat},${stop.lng}&navigate=yes` : "";
}

/**
 * Rota completa em etapas de até 9 paradas intermediárias (limite do app Google Maps no celular).
 * Cada etapa começa onde a anterior terminou.
 * - origin: endereço da loja; null = sem origem na URL (o Maps sai de onde o motoboy está).
 * - returnTo: loja como destino final quando a rota volta para a loja.
 */
export function buildGoogleMapsRouteChunks(
  origin: MapStop | null,
  stops: MapStop[],
  returnTo: MapStop | null = null,
  maxWaypointsPerChunk = 9
): RouteChunk[] {
  const points = (stops || []).map(toMapPoint).filter(Boolean);
  if (points.length === 0) return [];

  const originPoint = origin ? toMapPoint(origin) : "";
  const returnPoint = returnTo ? toMapPoint(returnTo) : "";
  // Sem volta: 9 intermediárias + 1 destino. Com volta: a loja é o destino.
  const stopsPerChunk = returnPoint ? maxWaypointsPerChunk : maxWaypointsPerChunk + 1;
  const total = points.length;
  const chunks: RouteChunk[] = [];

  for (let start = 0; start < total; start += stopsPerChunk) {
    const chunkPoints = points.slice(start, start + stopsPerChunk);
    const isLast = start + stopsPerChunk >= total;
    const chunkOrigin = start === 0 ? originPoint : points[start - 1];
    const destination = isLast && returnPoint ? returnPoint : chunkPoints[chunkPoints.length - 1];
    const waypoints = isLast && returnPoint ? chunkPoints : chunkPoints.slice(0, -1);
    const startNum = start + 1;
    const endNum = start + chunkPoints.length;

    chunks.push({
      chunkIndex: chunks.length,
      totalChunks: 0,
      label: `Etapa ${chunks.length + 1} (${startNum}–${endNum})`,
      stopsCount: chunkPoints.length,
      url: buildDirUrl(chunkOrigin, destination, waypoints),
      startStopIndex: startNum,
      endStopIndex: endNum,
    });
  }

  chunks.forEach((c) => {
    c.totalChunks = chunks.length;
    if (chunks.length === 1) c.label = "Rota Completa no Maps";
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

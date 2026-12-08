import { describe, it, expect, vi, afterEach } from "vitest";
import {
  formatMapsAddress,
  buildSingleStopMapsUrl,
  buildSingleStopWazeUrl,
  buildGoogleMapsRouteChunks,
  isMobileDevice,
  type StopAddress,
  openExternalMapUrl,
} from "./delivery-maps-links";

// Dados fictícios
const addr = (n: number) =>
  formatMapsAddress({ street: "Rua Teste", number: String(n), neighborhood: "Centro", city: "Cidade Exemplo", state: "mt" });

describe("delivery-maps-links", () => {
  describe("formatMapsAddress", () => {
    it("monta rua, número - bairro, cidade - UF, Brasil sem CEP e sem complemento", () => {
      expect(
        formatMapsAddress({ street: " Rua das Flores ", number: "50", neighborhood: "Centro", city: "Cidade Exemplo", state: "mt", cep: "78000-000" } as StopAddress)
      ).toBe("Rua das Flores, 50 - Centro, Cidade Exemplo - MT, Brasil");
    });

    it("pula partes vazias", () => {
      expect(formatMapsAddress({ street: "Rua A", number: "", neighborhood: "", city: "Cidade", state: "SP" })).toBe(
        "Rua A - Cidade - SP, Brasil"
      );
      expect(formatMapsAddress({})).toBe("");
    });
  });

  describe("buildSingleStopMapsUrl", () => {
    it("usa o endereço completo encodado, não a coordenada do geocoder", () => {
      const url = buildSingleStopMapsUrl({ address: addr(50), lat: -15.6, lng: -56.1 });
      expect(url).toBe(
        "https://www.google.com/maps/dir/?api=1&destination=Rua%20Teste%2C%2050%20-%20Centro%2C%20Cidade%20Exemplo%20-%20MT%2C%20Brasil&travelmode=driving"
      );
    });

    it("usa lat,lng quando a loja fixou o pino à mão", () => {
      const url = buildSingleStopMapsUrl({ address: addr(50), lat: -15.6, lng: -56.1, manualCoordinates: true });
      expect(url).toBe("https://www.google.com/maps/dir/?api=1&destination=-15.6%2C-56.1&travelmode=driving");
    });

    it("cai para lat,lng só sem endereço, e vazio sem nada", () => {
      expect(buildSingleStopMapsUrl({ lat: -15.6, lng: -56.1 })).toContain("destination=-15.6%2C-56.1");
      expect(buildSingleStopMapsUrl({ lat: 0, lng: 0 })).toBe("");
    });
  });

  describe("buildSingleStopWazeUrl", () => {
    it("usa q=endereço, ou ll= com pino manual", () => {
      expect(buildSingleStopWazeUrl({ address: "Rua A, 1 - Centro" })).toBe(
        "https://waze.com/ul?q=Rua%20A%2C%201%20-%20Centro&navigate=yes"
      );
      expect(buildSingleStopWazeUrl({ address: "Rua A", lat: -15.6, lng: -56.1, manualCoordinates: true })).toBe(
        "https://waze.com/ul?ll=-15.6,-56.1&navigate=yes"
      );
    });
  });

  describe("buildGoogleMapsRouteChunks", () => {
    const store = { address: "Av Loja, 10 - Centro, Cidade Exemplo - MT, Brasil", lat: -15.5, lng: -56.0 };
    const makeStops = (n: number) => Array.from({ length: n }, (_, i) => ({ address: addr(i + 1), lat: -15.6, lng: -56.1 }));
    const param = (url: string, key: string) => new URL(url).searchParams.get(key);

    it("retorna vazio sem paradas", () => {
      expect(buildGoogleMapsRouteChunks(store, [])).toEqual([]);
    });

    it("1 etapa até 10 paradas: origem = endereço da loja, waypoints com | e destino = última", () => {
      const chunks = buildGoogleMapsRouteChunks(store, makeStops(3), null, 9);
      expect(chunks).toHaveLength(1);
      expect(chunks[0].label).toBe("Rota Completa no Maps");
      expect(chunks[0].url).toContain("origin=Av%20Loja%2C%2010");
      expect(chunks[0].url).toContain("&waypoints=Rua%20Teste%2C%201%20");
      expect(chunks[0].url).toContain("%7CRua%20Teste%2C%202%20");
      expect(chunks[0].url.endsWith("&travelmode=driving")).toBe(true);
      expect(param(chunks[0].url, "origin")).toBe(store.address);
      expect(param(chunks[0].url, "waypoints")).toBe(`${addr(1)}|${addr(2)}`);
      expect(param(chunks[0].url, "destination")).toBe(addr(3));
    });

    it("15 paradas sem volta: 2 etapas, a 2ª sai da parada 10", () => {
      const chunks = buildGoogleMapsRouteChunks(store, makeStops(15), null, 9);
      expect(chunks).toHaveLength(2);
      expect(chunks[0].label).toBe("Etapa 1 (1–10)");
      expect(param(chunks[0].url, "waypoints")!.split("|")).toHaveLength(9);
      expect(param(chunks[0].url, "destination")).toBe(addr(10));
      expect(chunks[1].label).toBe("Etapa 2 (11–15)");
      expect(param(chunks[1].url, "origin")).toBe(addr(10));
      expect(param(chunks[1].url, "destination")).toBe(addr(15));
    });

    it("15 paradas com volta: etapas de 9 e a última termina na loja", () => {
      const chunks = buildGoogleMapsRouteChunks(store, makeStops(15), store, 9);
      expect(chunks).toHaveLength(2);
      expect(chunks[0].endStopIndex).toBe(9);
      expect(chunks[1].startStopIndex).toBe(10);
      expect(param(chunks[1].url, "origin")).toBe(addr(9));
      expect(param(chunks[1].url, "waypoints")!.split("|")).toHaveLength(6);
      expect(param(chunks[1].url, "destination")).toBe(store.address);
    });

    it("sem origem: o Maps sai da localização do motoboy", () => {
      const chunks = buildGoogleMapsRouteChunks(null, makeStops(2));
      expect(param(chunks[0].url, "origin")).toBeNull();
      expect(param(chunks[0].url, "waypoints")).toBe(addr(1));
      expect(param(chunks[0].url, "destination")).toBe(addr(2));
    });

    it("1 parada com volta à loja: a parada vira waypoint e a loja o destino", () => {
      const chunks = buildGoogleMapsRouteChunks(store, makeStops(1), store);
      expect(param(chunks[0].url, "waypoints")).toBe(addr(1));
      expect(param(chunks[0].url, "destination")).toBe(store.address);
    });
  });

  describe("openExternalMapUrl", () => {
    const originalUserAgent = navigator.userAgent;
    const originalLocation = window.location;

    afterEach(() => {
      Object.defineProperty(navigator, "userAgent", {
        value: originalUserAgent,
        configurable: true,
      });
      Object.defineProperty(window, "location", {
        value: originalLocation,
        configurable: true,
      });
      vi.restoreAllMocks();
    });

    it("deve detectar corretamente mobile e desktop pelo userAgent", () => {
      expect(isMobileDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)")).toBe(true);
      expect(isMobileDevice("Mozilla/5.0 (Linux; Android 14; Pixel 8)")).toBe(true);
      expect(isMobileDevice("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe(false);
    });

    it("no mobile deve navegar na mesma aba com location.assign sem abrir nova aba", () => {
      Object.defineProperty(navigator, "userAgent", {
        value: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)",
        configurable: true,
      });
      const assignMock = vi.fn();
      Object.defineProperty(window, "location", {
        value: { ...originalLocation, assign: assignMock },
        configurable: true,
      });
      const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);

      openExternalMapUrl("https://waze.com/ul?ll=-23.5,-46.6&navigate=yes");

      expect(assignMock).toHaveBeenCalledWith("https://waze.com/ul?ll=-23.5,-46.6&navigate=yes");
      expect(openSpy).not.toHaveBeenCalled();
    });

    it("no desktop deve abrir em nova aba com noopener,noreferrer", () => {
      Object.defineProperty(navigator, "userAgent", {
        value: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        configurable: true,
      });
      const assignMock = vi.fn();
      Object.defineProperty(window, "location", {
        value: { ...originalLocation, assign: assignMock },
        configurable: true,
      });
      const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);

      openExternalMapUrl("https://www.google.com/maps/dir/?api=1&destination=-23.5,-46.6");

      expect(openSpy).toHaveBeenCalledWith(
        "https://www.google.com/maps/dir/?api=1&destination=-23.5,-46.6",
        "_blank",
        "noopener,noreferrer"
      );
      expect(assignMock).not.toHaveBeenCalled();
    });
  });
});

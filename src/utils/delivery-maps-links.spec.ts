import { describe, it, expect, vi, afterEach } from "vitest";
import {
  buildSingleStopMapsUrl,
  buildSingleStopWazeUrl,
  buildGoogleMapsRouteChunks,
  isMobileDevice,
  openExternalMapUrl,
} from "./delivery-maps-links";

describe("delivery-maps-links", () => {
  describe("buildSingleStopMapsUrl", () => {
    it("deve usar lat,lng direto quando manualCoordinates for true", () => {
      const url = buildSingleStopMapsUrl({
        lat: -23.5505,
        lng: -46.6333,
        addressText: "Av Paulista, 1000",
        placeId: "place_123",
        locationPrecision: "ROOFTOP",
        manualCoordinates: true,
      });

      expect(url).toBe("https://www.google.com/maps/dir/?api=1&destination=-23.5505,-46.6333&travelmode=driving");
    });

    it("deve incluir destination_place_id quando precisão for ROOFTOP com placeId", () => {
      const url = buildSingleStopMapsUrl({
        lat: -23.5505,
        lng: -46.6333,
        addressText: "Av Paulista, 1000",
        placeId: "ChIJ12345",
        locationPrecision: "ROOFTOP",
      });

      expect(url).toContain("destination_place_id=ChIJ12345");
      expect(url).toContain("destination=Av%20Paulista%2C%201000");
    });

    it("deve usar o endereço textual formatado quando precisão for APPROXIMATE", () => {
      const url = buildSingleStopMapsUrl({
        lat: -23.5505,
        lng: -46.6333,
        addressText: "Rua das Flores, 50 - Centro, Cidade - SP",
        locationPrecision: "APPROXIMATE",
      });

      expect(url).toBe("https://www.google.com/maps/dir/?api=1&destination=Rua%20das%20Flores%2C%2050%20-%20Centro%2C%20Cidade%20-%20SP&travelmode=driving");
    });

    it("deve usar lat,lng como fallback quando não houver endereço textual nem placeId", () => {
      const url = buildSingleStopMapsUrl({
        lat: -23.5505,
        lng: -46.6333,
      });

      expect(url).toBe("https://www.google.com/maps/dir/?api=1&destination=-23.5505,-46.6333&travelmode=driving");
    });
  });

  describe("buildSingleStopWazeUrl", () => {
    it("deve gerar URL do Waze corretamente", () => {
      const url = buildSingleStopWazeUrl(-23.5505, -46.6333);
      expect(url).toBe("https://waze.com/ul?ll=-23.5505,-46.6333&navigate=yes");
    });
  });

  describe("buildGoogleMapsRouteChunks", () => {
    const origin = { lat: -23.5, lng: -46.6 };

    it("deve retornar array vazio se não houver paradas", () => {
      expect(buildGoogleMapsRouteChunks(origin, [])).toEqual([]);
    });

    it("deve manter 1 chunk para até 10 paradas sem retorno à loja", () => {
      const stops = Array.from({ length: 8 }, (_, i) => ({
        lat: -23.5 + i * 0.01,
        lng: -46.6 + i * 0.01,
        orderNumber: i + 1,
      }));

      const chunks = buildGoogleMapsRouteChunks(origin, stops, false, 9);
      expect(chunks).toHaveLength(1);
      expect(chunks[0].totalChunks).toBe(1);
      expect(chunks[0].stopsCount).toBe(8);
      expect(chunks[0].url).toContain(`origin=${origin.lat},${origin.lng}`);
    });

    it("deve fatiar em 2 chunks para 15 paradas sem retorno", () => {
      const stops = Array.from({ length: 15 }, (_, i) => ({
        lat: -23.5 + i * 0.01,
        lng: -46.6 + i * 0.01,
        orderNumber: i + 1,
      }));

      // stopsPerChunk = 9 + 1 = 10
      // Chunk 1: paradas 1–10 (origin = loja)
      // Chunk 2: paradas 11–15 (origin = parada 10)
      const chunks = buildGoogleMapsRouteChunks(origin, stops, false, 9);
      expect(chunks).toHaveLength(2);
      expect(chunks[0].totalChunks).toBe(2);
      expect(chunks[0].startStopIndex).toBe(1);
      expect(chunks[0].endStopIndex).toBe(10);
      expect(chunks[0].label).toBe("Etapa 1 (1–10)");

      expect(chunks[1].startStopIndex).toBe(11);
      expect(chunks[1].endStopIndex).toBe(15);
      expect(chunks[1].label).toBe("Etapa 2 (11–15)");
      // Origem do chunk 2 deve ser a parada 10
      expect(chunks[1].url).toContain(`origin=${stops[9].lat},${stops[9].lng}`);
    });

    it("deve fatiar corretamente com retorno à loja", () => {
      const stops = Array.from({ length: 15 }, (_, i) => ({
        lat: -23.5 + i * 0.01,
        lng: -46.6 + i * 0.01,
        orderNumber: i + 1,
      }));

      // returnToStore = true -> stopsPerChunk = 9
      // Chunk 1: paradas 1–9
      // Chunk 2: paradas 10–15 -> destino final = loja
      const chunks = buildGoogleMapsRouteChunks(origin, stops, true, 9);
      expect(chunks).toHaveLength(2);
      expect(chunks[0].endStopIndex).toBe(9);
      expect(chunks[1].startStopIndex).toBe(10);
      expect(chunks[1].endStopIndex).toBe(15);
      // Último chunk deve ter a loja como destino
      expect(chunks[1].url).toContain(`destination=${origin.lat},${origin.lng}`);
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

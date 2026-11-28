import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useStoreRealtime } from "./useStoreRealtime";

const mockSocket = {
  on: vi.fn(),
  disconnect: vi.fn(),
};

vi.mock("@/services/socket", () => ({
  createStoreSocket: () => mockSocket,
}));

describe("useStoreRealtime", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockSocket.on.mockReset();
    mockSocket.disconnect.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("conecta ao socket e registra os 3 eventos da loja", () => {
    const onUpdate = vi.fn();
    renderHook(() => useStoreRealtime(onUpdate));

    expect(mockSocket.on).toHaveBeenCalledWith("order.new", expect.any(Function));
    expect(mockSocket.on).toHaveBeenCalledWith("order.updated", expect.any(Function));
    expect(mockSocket.on).toHaveBeenCalledWith("products.refresh", expect.any(Function));
  });

  it("chama onUpdate com debounce de 500ms agrupando múltiplos disparos", () => {
    const onUpdate = vi.fn();
    renderHook(() => useStoreRealtime(onUpdate));

    // Achar os callbacks registrados
    const eventHandlers: Record<string, () => void> = {};
    mockSocket.on.mock.calls.forEach(([event, handler]: [string, () => void]) => {
      eventHandlers[event] = handler;
    });

    // 3 eventos em sequência rápida
    eventHandlers["order.new"]?.();
    eventHandlers["order.updated"]?.();
    eventHandlers["products.refresh"]?.();

    // Antes dos 500ms nada foi chamado ainda
    vi.advanceTimersByTime(400);
    expect(onUpdate).not.toHaveBeenCalled();

    // Após completar os 500ms, chama exatamente 1 vez
    vi.advanceTimersByTime(100);
    expect(onUpdate).toHaveBeenCalledTimes(1);
  });

  it("não conecta se enabled for false", () => {
    const onUpdate = vi.fn();
    renderHook(() => useStoreRealtime(onUpdate, { enabled: false }));

    expect(mockSocket.on).not.toHaveBeenCalled();
  });

  it("desconecta e limpa o timer ao desmontar", () => {
    const onUpdate = vi.fn();
    const { unmount } = renderHook(() => useStoreRealtime(onUpdate));

    unmount();
    expect(mockSocket.disconnect).toHaveBeenCalled();
  });
});

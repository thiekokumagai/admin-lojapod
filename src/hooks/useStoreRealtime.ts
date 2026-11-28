import { useEffect, useRef } from "react";
import { createStoreSocket } from "@/services/socket";

export interface UseStoreRealtimeOptions {
  enabled?: boolean;
  debounceMs?: number;
}

/**
 * Hook para escutar eventos em tempo real da loja via WebSocket (order.new, order.updated, products.refresh).
 * Agrupa atualizações consecutivas com debounce (padrão 500 ms) para evitar múltiplos recarregamentos na tela.
 */
export function useStoreRealtime(
  onUpdate: () => void,
  options: UseStoreRealtimeOptions = {},
) {
  const { enabled = true, debounceMs = 500 } = options;
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  useEffect(() => {
    if (!enabled) return;

    const socket = createStoreSocket();
    let timer: any = null;

    const trigger = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        onUpdateRef.current?.();
      }, debounceMs);
    };

    socket.on("order.new", trigger);
    socket.on("order.updated", trigger);
    socket.on("products.refresh", trigger);

    return () => {
      if (timer) clearTimeout(timer);
      socket.disconnect();
    };
  }, [enabled, debounceMs]);
}

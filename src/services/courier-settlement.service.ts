import { apiFetch } from "./api";

export type SettlementMethod = "cash" | "pix" | "credit" | "debit" | "meal_voucher" | "food_voucher";

export interface CourierDayOrder {
  id: string;
  orderNumber: number;
  customerName: string;
  neighborhood: string | null;
  paymentMethod: string | null;
  /** Forma canônica (cash, pix, credit, debit, meal_voucher, food_voucher, credit_online...). */
  method: string | null;
  status: string;
  paymentStatus: string;
  totalOrder: number;
  changeAmount: number;
  amountProvided: number | null;
  isCash: boolean;
}

export interface CourierDay {
  courierId: string;
  courierName: string;
  routeCount: number;
  feeTotal: number;
  orders: CourierDayOrder[];
  returnedOrders: CourierDayOrder[];
}

export interface CourierSettlement {
  date: string;
  /** Loja com "Pix na maquininha" ligado nas configurações de pagamento. */
  pixOnTerminal: boolean;
  couriers: CourierDay[];
}

export const courierSettlementService = {
  get: async (date: string, courierId?: string): Promise<CourierSettlement> => {
    const params = new URLSearchParams({ date });
    if (courierId) params.set("courierId", courierId);
    const response = await apiFetch(`/couriers/settlement?${params.toString()}`);
    return response.json();
  },

  /** Baixa em lote (tudo ou nada). `paymentMethod` só quando o cliente pagou numa forma diferente. */
  receive: async (
    items: Array<{ orderId: string; paymentMethod?: SettlementMethod }>,
  ): Promise<{ received: Array<{ orderId: string; orderNumber: number }>; total: number }> => {
    const response = await apiFetch("/couriers/settlement/receive", {
      method: "POST",
      body: JSON.stringify({ items }),
    });
    return response.json();
  },

  /** Motoboy voltou com o pedido sem entregar. */
  returnOrder: async (orderId: string): Promise<{ orderId: string; orderNumber: number; status: string }> => {
    const response = await apiFetch(`/couriers/settlement/orders/${orderId}/return`, { method: "POST" });
    return response.json();
  },
};

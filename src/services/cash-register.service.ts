import { apiFetch } from "./api";
import { Order } from "../types/order";

export interface CashRegister {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface CashRegisterSummary {
  cashRegister: CashRegister;
  summary: {
    totalReceived: number;
    totalGross: number;
    totalCardFees: number;
    totalEntries: number;
    totalOutflows: number;
    motoboyOutflows: number;
    totalNet: number;
    totalsByMethod: Record<string, number>;
    orderCount: number;
  };
  orders: Order[];
}

/** O que ainda falta acertar com um motoboy (o detalhe fica no Acerto do Motoboy). */
export interface DailyCourierSummary {
  courierId: string;
  courierName: string;
  pendingCount: number;
  pendingTotal: number;
  /** Troco que ainda está com ele (pedidos em dinheiro sem acerto). */
  pendingChange: number;
  /** Cartão (crédito/débito) ainda sem acerto: os comprovantes estão com ele. */
  pendingCard: number;
}

export interface DailyCashCheck {
  date: string;
  totalReceived: number;
  orderCount: number;
  methods: Array<{ method: string; total: number; orderCount: number }>;
  orders: Array<{
    id: string;
    orderNumber: number;
    customerName: string;
    paymentMethod: string | null;
    totalReceived: number;
    paymentDate: string | null;
  }>;
  unpaidOrders: Array<{
    id: string;
    orderNumber: number;
    customerName: string;
    paymentMethod: string | null;
    status: string;
    totalOrder: number;
    createdAt: string;
    courierId: string | null;
    courierName: string | null;
  }>;
  unpaidTotal: number;
  couriers: DailyCourierSummary[];
  transactions: Array<{
    id: string;
    type: "ENTRY" | "OUTFLOW" | string;
    category: string | null;
    amount: number;
    description: string;
    date: string;
  }>;
}

export const cashRegisterService = {
  /** Conferência do dia (`date` = AAAA-MM-DD, no fuso da loja). */
  getDailyCheck: async (date: string): Promise<DailyCashCheck> => {
    const response = await apiFetch(`/cash-registers/daily-check?date=${encodeURIComponent(date)}`);
    return response.json();
  },

  findAll: async (): Promise<CashRegister[]> => {
    const response = await apiFetch("/cash-registers");
    return response.json();
  },

  getSummary: async (id: string): Promise<CashRegisterSummary> => {
    const response = await apiFetch(`/cash-registers/${id}/summary`);
    return response.json();
  },

  create: async (data: { title: string; startDate: string; endDate: string; initialValue?: number }): Promise<CashRegister> => {
    const response = await apiFetch("/cash-registers", {
      method: "POST",
      body: JSON.stringify(data),
    });
    return response.json();
  },

  update: async (id: string, data: Partial<{ title: string; startDate: string; endDate: string }>): Promise<CashRegister> => {
    const response = await apiFetch(`/cash-registers/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
    return response.json();
  },

  delete: async (id: string): Promise<void> => {
    await apiFetch(`/cash-registers/${id}`, {
      method: "DELETE",
    });
  },
};

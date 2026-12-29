import type { OrderStatus, PaymentStatus } from "@/types/order";

/** Tons de selo. Todos com texto -800 sobre fundo -100 (contraste AA). */
export const STATUS_TONES = {
  neutral: "bg-slate-100 text-slate-800 border-slate-200",
  info: "bg-blue-100 text-blue-800 border-blue-200",
  warning: "bg-amber-100 text-amber-800 border-amber-200",
  success: "bg-emerald-100 text-emerald-800 border-emerald-200",
  danger: "bg-rose-100 text-rose-800 border-rose-200",
  accent: "bg-purple-100 text-purple-800 border-purple-200",
} as const;

export type StatusTone = keyof typeof STATUS_TONES;

/** Fonte única de nome e cor dos status de pedido (as mesmas cores do kanban). */
export const ORDER_STATUS: Record<OrderStatus, { label: string; tone: StatusTone }> = {
  PENDING: { label: "Pendente", tone: "warning" },
  CONFIRMED: { label: "Separado", tone: "info" },
  DISPATCHED: { label: "Enviado", tone: "accent" },
  COMPLETED: { label: "Entregue", tone: "success" },
  CANCELLED: { label: "Cancelado", tone: "danger" },
};

export const PAYMENT_STATUS: Record<PaymentStatus, { label: string; tone: StatusTone }> = {
  PENDING: { label: "Não pago", tone: "danger" },
  PAID: { label: "Pago", tone: "success" },
};

import type { ReactNode } from "react";
import type { OrderStatus, PaymentStatus } from "@/types/order";
import { ORDER_STATUS, PAYMENT_STATUS, STATUS_TONES, type StatusTone } from "./status";
import { cn } from "@/lib/utils";

/** Selo genérico: use `tone` para qualquer status que não seja de pedido ou pagamento. */
export function StatusBadge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: StatusTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold",
        STATUS_TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function OrderStatusBadge({ status, className }: { status: OrderStatus; className?: string }) {
  const { label, tone } = ORDER_STATUS[status] ?? { label: status, tone: "neutral" as const };
  return (
    <StatusBadge tone={tone} className={className}>
      {label}
    </StatusBadge>
  );
}

export function PaymentStatusBadge({ status, className }: { status: PaymentStatus; className?: string }) {
  const { label, tone } = PAYMENT_STATUS[status] ?? { label: status, tone: "neutral" as const };
  return (
    <StatusBadge tone={tone} className={className}>
      {label}
    </StatusBadge>
  );
}

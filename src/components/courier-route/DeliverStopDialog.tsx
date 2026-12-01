import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface DeliverStopOrder {
  id: string;
  orderNumber: number;
  customerName?: string | null;
  totalOrder?: number | null;
  paymentMethod?: string | null;
  paymentStatus?: string | null;
}

interface DeliverStopDialogProps {
  order: DeliverStopOrder | null;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirm: (orderId: string) => void;
}

/** "Entregue": muda apenas o status da entrega; o recebimento fica em aberto para conferência no acerto. */
export default function DeliverStopDialog({ order, isSubmitting, onClose, onConfirm }: DeliverStopDialogProps) {
  const isPaidOnline = order?.paymentStatus === "PAID";

  return (
    <Dialog open={!!order} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-slate-900">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" /> Entregar pedido #{order?.orderNumber}
          </DialogTitle>
          <DialogDescription className="text-slate-600 text-sm">
            {isPaidOnline
              ? "Este pedido já foi pago online. Deseja confirmar a entrega?"
              : `Confirmar a entrega${order?.customerName ? ` para ${order.customerName}` : ""}? O recebimento ficará em aberto para conferência com os comprovantes no acerto.`}
          </DialogDescription>
        </DialogHeader>

        <DialogFooter className="gap-3 sm:gap-3 pt-2">
          <Button
            variant="outline"
            className="hover:bg-slate-100 hover:text-slate-900 border-slate-300 text-slate-700 font-semibold"
            onClick={onClose}
          >
            Voltar
          </Button>
          <Button
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
            disabled={isSubmitting || !order}
            onClick={() => order && onConfirm(order.id)}
          >
            {isSubmitting ? "Salvando..." : "Confirmar entrega"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

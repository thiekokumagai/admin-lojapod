export interface OrderLoyaltyStatus {
  programType: string;
  rewardText: string;
  currentStamps: number;
  stampsRequired: number;
  pointsBalance: number;
  cashbackBalance: number;
  totalCompleted: number;
  currentTierPercent: number;
  status: string;
  /** Quanto este pedido ainda vai render quando for pago/concluído (0 se já creditado ou não pontua). */
  pendingStamps?: number;
  pendingPoints?: number;
  pendingCashback?: number;
  /** O pedido já pontuou (creditado). */
  orderEarned?: boolean;
}

import type { CourierImpact } from './courier-impact';

export type OrderStatus = 'PENDING' | 'CONFIRMED' | 'DISPATCHED' | 'COMPLETED' | 'CANCELLED';
export type PaymentStatus = 'PENDING' | 'PAID';

export interface OrderItem {
  id: string;
  orderId: string;
  productId: string;
  productItemId: string | null;
  productName: string;
  price: number;
  quantity: number;
  variation: string | null;
  observation?: string | null;
  imageUrl?: string;
  categoryName?: string;
  comboId?: string | null;
  isCombo?: boolean;
  isOrderBump?: boolean;
  orderBumpId?: string | null;
  /** Venda por peso: peso líquido (kg), preço/kg usado e origem do peso. */
  weightKg?: number | null;
  unitPricePerKg?: number | null;
  weightSource?: "SCALE" | "MANUAL" | null;
  comboSnapshot?: {
    comboId: string;
    comboName: string;
    comboPrice: number;
    quantity: number;
    items: Array<{
      productId: string;
      productItemId?: string | null;
      quantity: number;
      variation?: string | null;
      productName: string;
      productPrice: number;
    }>;
  } | null;
}

export interface Order {
  id: string;
  orderNumber: number;
  customerName: string;
  customerPhone: string;
  itemsTotal: number;
  freight: number;
  totalOrder: number;
  totalReceived: number;
  cardFee?: number;
  
  paymentDiscount?: number;
  installmentSurcharge?: number;
  couponDiscount?: number;
  couponFreightDiscount?: number;
  receiptDiscount?: number;
  receiptSurcharge?: number;
  referralCodeUsed?: string | null;
  referralDiscount?: number;
  referralCreditUsed?: number;
  
  appliedTaxRule?: any;
  appliedCouponRule?: any;
  paymentType: string;
  paymentMethod: string;
  onlineGateway?: string | null;
  gatewayCheckoutUrl?: string | null;
  deliveryModality?: string;
  uberDeliveryId?: string | null;
  uberTrackingUrl?: string | null;
  uberDeliveryStatus?: string | null;
  uberDeliveryFee?: number | null;
  street: string;
  number: string;
  neighborhood: string;
  city: string;
  state: string;
  cep: string;
  complement: string | null;
  observation?: string | null;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  installments?: number;
  couponId?: string | null;
  coupon?: {
    title: string;
    type: string;
  };
  loyaltyRedemption?: {
    id: string;
    rewardTitle: string;
    rewardType: string;
    status: string;
  } | null;
  loyaltyStatus?: OrderLoyaltyStatus | null;
  createdAt: string;
  updatedAt: string;
  items: OrderItem[];
  /** Só na resposta de cancelar/reativar pedido que estava numa rota de motoboy. */
  courierImpact?: CourierImpact | null;
  /** Só na resposta de recuperar pedido cancelado: por que a indicação continuou Cancelada. */
  referralNotice?: string | null;
}

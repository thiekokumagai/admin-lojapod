import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { OrderSummary } from "./OrderSummary";

vi.mock("@/hooks/useCoupons", () => ({ useCoupons: () => ({ data: [] }) }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }) }));

const baseProps = {
  subtotal: 100,
  deliveryFee: 8,
  discount: 0,
  total: 93,
  coupon: null,
  onApplyCoupon: vi.fn(),
  paymentMethod: "Dinheiro",
  onPaymentMethodChange: vi.fn(),
  creditInstallments: 1,
  onCreditInstallmentsChange: vi.fn(),
  installmentsOptions: [{ value: 1, interest: 0 }],
  isPaid: false,
  onIsPaidChange: vi.fn(),
  onSubmit: vi.fn(),
  isSubmitting: false,
  isValid: true,
  pixDiscountAmount: 0,
  creditInterestAmount: 0,
  isCalculatingFreight: false,
  customTotal: "",
  onCustomTotalChange: vi.fn(),
  showProductPrices: true,
  onShowProductPricesChange: vi.fn(),
  needsChange: false,
  onNeedsChangeChange: vi.fn(),
  changeFor: "",
  onChangeForChange: vi.fn(),
};

describe("OrderSummary — Indique e Ganhe na edição do pedido", () => {
  it("mostra o desconto de indicação já aplicado", () => {
    render(<OrderSummary {...baseProps} referralDiscount={15} />);
    expect(screen.getByText("Desconto (Indique e Ganhe)")).toBeInTheDocument();
    expect(screen.getByText(/-R\$\s*15,00/)).toBeInTheDocument();
  });

  it("pedido sem indicação: a linha não aparece", () => {
    render(<OrderSummary {...baseProps} />);
    expect(screen.queryByText("Desconto (Indique e Ganhe)")).toBeNull();
  });
});

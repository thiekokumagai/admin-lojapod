/**
 * Kit de peças de tela do admin. Mantido IDÊNTICO no admin da Pode Mais e no da Loja Pod:
 * ao mudar algo aqui, copie a pasta `components/page/` inteira para o outro admin.
 */
export { PageShell, type PageShellWidth } from "./PageShell";
export { PageHeader, type PageHeaderMoreAction } from "./PageHeader";
export { ListPage, type ListPageEmpty } from "./ListPage";
export { EmptyState } from "./EmptyState";
export { FormSection } from "./FormSection";
export { ConfirmDialog, type ConfirmOptions } from "./ConfirmDialog";
export { useConfirm } from "./useConfirm";
export { StatusBadge, OrderStatusBadge, PaymentStatusBadge } from "./StatusBadge";
export { ORDER_STATUS, PAYMENT_STATUS, STATUS_TONES, type StatusTone } from "./status";

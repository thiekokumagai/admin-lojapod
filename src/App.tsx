import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Toaster as SonnerToaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { isSuperAdmin } from "@/lib/auth";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import GoogleMapsLoader from "@/components/GoogleMapsLoader";
import { DynamicFavicon } from "@/components/DynamicFavicon";
import { AuthGatedPWAUpdatePrompt } from "@/components/auth/AuthGatedPWAUpdatePrompt";
import { AuthGatedManifestLink } from "@/components/auth/AuthGatedManifestLink";

function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    try {
      return await factory();
    } catch (error) {
      // Se falhar o carregamento dinâmico do chunk no celular por perda de rede ou atualização de hash
      const retryKey = "chunk_retry_" + (typeof window !== "undefined" ? window.location.pathname : "");
      const hasReloaded = typeof window !== "undefined" ? sessionStorage.getItem(retryKey) : null;
      if (!hasReloaded && typeof window !== "undefined") {
        sessionStorage.setItem(retryKey, "true");
        window.location.reload();
        return new Promise<{ default: T }>(() => {});
      }
      if (typeof window !== "undefined") {
        sessionStorage.removeItem(retryKey);
      }
      throw error;
    }
  });
}

const DashboardPage = lazyWithRetry(() => import("@/pages/DashboardPage"));
const ReportsPage = lazyWithRetry(() => import("@/pages/ReportsPage"));
const SuperAdminDashboardPage = lazyWithRetry(() => import("@/pages/SuperAdminDashboardPage"));
const OrdersPage = lazyWithRetry(() => import("@/pages/OrdersPage"));
const CreateOrderPage = lazyWithRetry(() => import("@/pages/CreateOrderPage"));
const EditOrderPage = lazyWithRetry(() => import("@/pages/EditOrderPage"));
const OrderDetailsPage = lazyWithRetry(() => import("@/pages/OrderDetailsPage"));
const DeliveryMapPage = lazyWithRetry(() => import("@/pages/DeliveryMapPage"));
const CouriersPage = lazyWithRetry(() => import("@/pages/CouriersPage"));
const CourierDetailsPage = lazyWithRetry(() => import("@/pages/CourierDetailsPage"));
const ProductsPage = lazyWithRetry(() => import("@/pages/ProductsPage"));
const CombosPage = lazyWithRetry(() => import("@/pages/CombosPage"));
const ComboDetailsPage = lazyWithRetry(() => import("@/pages/ComboDetailsPage"));
const CustomersPage = lazyWithRetry(() => import("@/pages/CustomersPage"));
const CustomerDetailsPage = lazyWithRetry(() => import("@/pages/CustomerDetailsPage"));
const ProductDetailsPage = lazyWithRetry(() => import("@/pages/ProductDetailsPage"));
const CategoriesPage = lazyWithRetry(() => import("@/pages/CategoriesPage"));
const CouponsPage = lazyWithRetry(() => import("@/pages/CouponsPage"));
const ReferralsPage = lazyWithRetry(() => import("@/pages/ReferralsPage"));
const SettingsPage = lazyWithRetry(() => import("@/pages/SettingsPage"));
const AppsPage = lazyWithRetry(() => import("@/pages/AppsPage"));
const LinksManagerPage = lazyWithRetry(() => import("@/pages/LinksManagerPage"));
const CashRegistersPage = lazyWithRetry(() => import("@/pages/CashRegistersPage"));
const CashRegisterDetailsPage = lazyWithRetry(() => import("@/pages/CashRegisterDetailsPage"));
const CurrentCashRegisterPage = lazyWithRetry(() => import("@/pages/CurrentCashRegisterPage"));
const DailyCashCheckPage = lazyWithRetry(() => import("@/pages/DailyCashCheckPage"));
const CourierSettlementPage = lazyWithRetry(() => import("@/pages/CourierSettlementPage"));
const CustosFixosPage = lazyWithRetry(() => import("@/pages/CustosFixosPage"));
const InvestmentsPage = lazyWithRetry(() => import("@/pages/InvestmentsPage"));
const PurchaseAnalysisPage = lazyWithRetry(() => import("@/pages/PurchaseAnalysisPage"));
const VariationPage = lazyWithRetry(() => import("@/pages/VariationPage"));
const VariationDetailsPage = lazyWithRetry(() => import("@/pages/VariationDetailsPage"));
const LoginPage = lazyWithRetry(() => import("@/pages/LoginPage"));
const SuperAdminStoresPage = lazyWithRetry(() => import("@/pages/SuperAdminStoresPage"));
const SuperAdminBillingPage = lazyWithRetry(() => import("@/pages/SuperAdminBillingPage"));
const SuperAdminTransactionsPage = lazyWithRetry(() => import("@/pages/SuperAdminTransactionsPage"));
const SuperAdminPlansPage = lazyWithRetry(() => import("@/pages/SuperAdminPlansPage"));
const NotFound = lazyWithRetry(() => import("@/pages/NotFound"));
const OrderPrintPage = lazyWithRetry(() => import("@/pages/OrderPrintPage"));
const BillingPage = lazyWithRetry(() => import("@/pages/BillingPage"));
const SuspendedStorePage = lazyWithRetry(() => import("@/pages/SuspendedStorePage"));
const ImportacaoPage = lazyWithRetry(() => import("@/pages/ImportacaoPage"));
const StockNotificationsPage = lazyWithRetry(() => import("@/pages/StockNotificationsPage"));
const AbandonedCartsPage = lazyWithRetry(() => import("@/pages/AbandonedCartsPage"));
const LoyaltyPage = lazyWithRetry(() => import("@/pages/LoyaltyPage"));
const OrderBumpsPage = lazyWithRetry(() => import("@/pages/OrderBumpsPage"));
const UsersPage = lazyWithRetry(() => import("@/pages/UsersPage"));
const CompositionsPage = lazyWithRetry(() => import("@/pages/CompositionsPage"));
const NoAccessPage = lazyWithRetry(() => import("@/pages/NoAccessPage"));

function LegacyRedirect({ to }: { to: string }) {
  const location = useLocation();
  return <Navigate to={`${to}${location.search}`} replace />;
}

const PublicCourierRoutePage = lazy(() => import("@/pages/PublicCourierRoutePage"));
// Vitrine do kit de telas: só em desenvolvimento. Em produção vira null e o arquivo nem entra no build.
const PageKitShowcasePage = import.meta.env.DEV ? lazy(() => import("@/pages/dev/PageKitShowcasePage")) : null;
const PublicCourierRouteEntryPage = lazy(() => import("@/pages/PublicCourierRouteEntryPage"));

function RouteFallback() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center" aria-busy="true" aria-label="Carregando">
      <div className="h-9 w-9 animate-spin rounded-full border-2 border-primary border-t-transparent" />
    </div>
  );
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      retry: 1,
    },
  },
});

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <GoogleMapsLoader />
      <DynamicFavicon />
      <TooltipProvider>
        <SonnerToaster />
        <BrowserRouter>
          {/* Montado uma vez só, só com login: aparece em qualquer tela logada (inclusive impressão e super-admin) sem duplicar */}
          <AuthGatedPWAUpdatePrompt />
          {/* "Instalar app" do navegador só depois do login */}
          <AuthGatedManifestLink />
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/rota/:token" element={<PublicCourierRoutePage />} />
              <Route path="/rota/:token/entrar" element={<PublicCourierRouteEntryPage />} />
              <Route element={<ProtectedRoute />}>
                <Route path="/suspended" element={<SuspendedStorePage />} />
                <Route path="/sem-acesso" element={<NoAccessPage />} />
                
                {/* Rotas exclusivas do Super Admin */}
                <Route element={<ProtectedRoute allowedRoles={["SUPER_ADMIN"]} />}>
                  <Route element={<AdminLayout />}>
                    <Route path="/super-admin/dashboard" element={<SuperAdminDashboardPage />} />
                    <Route path="/super-admin/lojas" element={<SuperAdminStoresPage />} />
                    <Route path="/super-admin/assinaturas" element={<SuperAdminBillingPage />} />
                    <Route path="/super-admin/transacoes" element={<SuperAdminTransactionsPage />} />
                    <Route path="/super-admin/planos" element={<SuperAdminPlansPage />} />
                  </Route>
                </Route>

                {/* Rotas da Loja: Admin acessa tudo; funcionários (USER) só as telas liberadas */}
                <Route element={<ProtectedRoute allowedRoles={["ADMIN", "USER"]} checkScreenPermissions />}>
                  <Route path="/pedidos/:id/imprimir" element={<OrderPrintPage />} />
                  <Route element={<AdminLayout />}>
                    <Route path="/" element={<DashboardPage />} />
                    <Route path="/relatorios" element={<ReportsPage />} />
                    <Route path="/pedidos" element={<OrdersPage />} />
                    <Route path="/pedidos/novo" element={<CreateOrderPage />} />
                    <Route path="/pedidos/:id/editar" element={<EditOrderPage />} />
                    <Route path="/pedidos/:id" element={<OrderDetailsPage />} />
                    <Route path="/fidelidade" element={<LoyaltyPage />} />
                    <Route path="/mapa-entregas" element={<DeliveryMapPage />} />
                    <Route path="/entregas/rotas" element={<DeliveryMapPage />} />
                    <Route path="/motoboys" element={<CouriersPage />} />
                    <Route path="/motoboys/:id" element={<CourierDetailsPage />} />
                    <Route path="/clientes" element={<CustomersPage />} />
                    <Route path="/clientes/:id" element={<CustomerDetailsPage />} />
                    <Route path="/produtos" element={<ProductsPage />} />
                    <Route path="/produtos/:id" element={<ProductDetailsPage />} />
                    <Route path="/composicoes" element={<CompositionsPage />} />
                    <Route path="/combos" element={<CombosPage />} />
                    <Route path="/combos/:id" element={<ComboDetailsPage />} />
                    <Route path="/sugestoes" element={<OrderBumpsPage />} />
                    <Route path="/avise-me" element={<StockNotificationsPage />} />
                    <Route path="/carrinhos-abandonados" element={<AbandonedCartsPage />} />
                    <Route path="/categorias" element={<CategoriesPage />} />
                    <Route path="/cupons" element={<CouponsPage />} />
                    <Route path="/indicacoes" element={<ReferralsPage />} />
                    <Route path="/entregas" element={<Navigate to="/configuracoes?secao=entrega" replace />} />
                    <Route path="/pagamentos" element={<Navigate to="/configuracoes?secao=pagamentos" replace />} />
                    <Route path="/configuracoes" element={<SettingsPage />} />
                    <Route path="/apps" element={<AppsPage />} />
                    <Route path="/minha-assinatura" element={<BillingPage />} />
                    <Route path="/marketing/links" element={<LinksManagerPage />} />
                    <Route path="/caixa" element={<CashRegistersPage />} />
                    <Route path="/caixa/:id" element={<CashRegisterDetailsPage />} />
                    <Route path="/financeiro/atual" element={<CurrentCashRegisterPage tab="caixa" />} />
                    <Route path="/financeiro/atual/conferencia" element={<CurrentCashRegisterPage tab="conferencia" />} />
                    <Route path="/financeiro/atual/acerto-motoboy" element={<CurrentCashRegisterPage tab="acerto-motoboy" />} />
                    <Route path="/financeiro/conferencia" element={<LegacyRedirect to="/financeiro/atual/conferencia" />} />
                    <Route path="/financeiro/acerto-motoboy" element={<LegacyRedirect to="/financeiro/atual/acerto-motoboy" />} />
                    <Route path="/financeiro/custos-fixos" element={<CustosFixosPage />} />
                    <Route path="/investimentos" element={<InvestmentsPage />} />
                    <Route path="/investimentos/simulacao" element={<PurchaseAnalysisPage />} />
                    <Route path="/investimentos/analise-compras" element={<PurchaseAnalysisPage />} />
                    <Route path="/variacoes" element={<VariationPage />} />
                    <Route path="/variacoes/:id" element={<VariationDetailsPage />} />
                    <Route path="/importacao" element={<ImportacaoPage />} />
                    <Route path="/dominio" element={<Navigate to="/configuracoes?secao=dominio" replace />} />
                    <Route path="/usuarios" element={<UsersPage />} />
                    {PageKitShowcasePage && <Route path="/dev/pecas" element={<PageKitShowcasePage />} />}
                  </Route>
                </Route>

              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;

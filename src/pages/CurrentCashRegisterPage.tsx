import { useMemo } from "react";
import { Link, useLocation } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bike, ClipboardCheck, Landmark, Plus } from "lucide-react";
import CashRegisterDetailsPage from "./CashRegisterDetailsPage";
import DailyCashCheckPage from "./DailyCashCheckPage";
import CourierSettlementPage from "./CourierSettlementPage";
import { Button } from "@/components/ui/button";
import { cashRegisterService } from "@/services/cash-register.service";
import { courierSettlementService } from "@/services/courier-settlement.service";
import { useStoreRealtime } from "@/hooks/useStoreRealtime";
import { hasPermission } from "@/lib/permissions";
import { useSettings } from "@/hooks/useSettings";
import { getStoreTimezone } from "@/utils/date-timezone";

interface CurrentCashRegisterPageProps {
  tab?: "caixa" | "conferencia" | "acerto-motoboy";
}

export default function CurrentCashRegisterPage({ tab }: CurrentCashRegisterPageProps) {
  const location = useLocation();
  const queryClient = useQueryClient();
  const { data: settings } = useSettings();
  const storeTimeZone = useMemo(() => getStoreTimezone(settings), [settings]);

  const activeTab: "caixa" | "conferencia" | "acerto-motoboy" =
    tab ??
    (location.pathname.includes("/conferencia")
      ? "conferencia"
      : location.pathname.includes("/acerto-motoboy")
      ? "acerto-motoboy"
      : "caixa");

  const todayStr = useMemo(
    () =>
      new Intl.DateTimeFormat("en-CA", {
        timeZone: storeTimeZone,
      }).format(new Date()),
    [storeTimeZone],
  );

  // Consulta de caixas
  const { data: registers, isLoading: isLoadingRegisters } = useQuery({
    queryKey: ["cash-registers"],
    queryFn: cashRegisterService.findAll,
  });

  // Consulta de acerto do dia para obter motoboys com pendência
  const { data: settlementData } = useQuery({
    queryKey: ["courier-settlement", todayStr],
    queryFn: () => courierSettlementService.get(todayStr),
  });

  // Atualização em tempo real das consultas do Caixa Atual
  useStoreRealtime(() => {
    queryClient.invalidateQueries({ queryKey: ["cash-registers"] });
    queryClient.invalidateQueries({ queryKey: ["courier-settlement", todayStr] });
  });

  const pendingCouriers = useMemo(() => {
    const couriers = settlementData?.couriers ?? [];
    return couriers.filter((c) => c.orders.some((o) => o.paymentStatus !== "PAID")).length;
  }, [settlementData]);

  const openRegister = registers?.find((r) => {
    const startStr = r.startDate ? r.startDate.split("T")[0] : "";
    const endStr = r.endDate ? r.endDate.split("T")[0] : "";
    return todayStr >= startStr && todayStr <= endStr;
  });

  const canSeeCash = hasPermission("cash_current");
  const canSeeConference = hasPermission("cash_current");
  const canSeeCourier = hasPermission("cash_current") || hasPermission("couriers");

  return (
    <div className="space-y-6 pb-12">
      {/* Abas superiores do Caixa Atual */}
      <div className="border-b border-slate-200">
        {/* No celular: rótulos curtos e rolagem lateral em vez de quebrar em duas linhas */}
        <nav
          className="-mb-px flex gap-5 overflow-x-auto whitespace-nowrap [scrollbar-width:none] sm:gap-6 [&::-webkit-scrollbar]:hidden"
          aria-label="Abas do Caixa Atual"
          role="tablist"
        >
          {canSeeCash && (
            <Link
              to="/financeiro/atual"
              role="tab"
              aria-selected={activeTab === "caixa"}
              className={`flex shrink-0 items-center gap-2 border-b-2 py-3 px-1 text-sm font-semibold transition-colors ${
                activeTab === "caixa"
                  ? "border-primary text-primary"
                  : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
              }`}
            >
              <Landmark className="h-4 w-4" />
              Caixa
            </Link>
          )}

          {canSeeConference && (
            <Link
              to="/financeiro/atual/conferencia"
              role="tab"
              aria-selected={activeTab === "conferencia"}
              className={`flex shrink-0 items-center gap-2 border-b-2 py-3 px-1 text-sm font-semibold transition-colors ${
                activeTab === "conferencia"
                  ? "border-primary text-primary"
                  : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
              }`}
            >
              <ClipboardCheck className="h-4 w-4" />
              <span className="sm:hidden">Conferência</span>
              <span className="hidden sm:inline">Conferência do Dia</span>
            </Link>
          )}

          {canSeeCourier && (
            <Link
              to="/financeiro/atual/acerto-motoboy"
              role="tab"
              aria-selected={activeTab === "acerto-motoboy"}
              className={`flex shrink-0 items-center gap-2 border-b-2 py-3 px-1 text-sm font-semibold transition-colors ${
                activeTab === "acerto-motoboy"
                  ? "border-primary text-primary"
                  : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
              }`}
            >
              <Bike className="h-4 w-4" />
              <span>
                <span className="sm:hidden">Acerto</span>
                <span className="hidden sm:inline">Acerto do Motoboy</span>
                {pendingCouriers > 0 ? ` (${pendingCouriers})` : ""}
              </span>
            </Link>
          )}
        </nav>
      </div>

      {/* Conteúdo da aba selecionada */}
      {activeTab === "caixa" && (
        isLoadingRegisters ? (
          <div className="p-8 text-slate-500">Verificando caixa atual...</div>
        ) : openRegister ? (
          <CashRegisterDetailsPage currentId={openRegister.id} />
        ) : (
          <div className="p-8 flex flex-col items-center justify-center min-h-[50vh] space-y-6 text-center">
            <h2 className="text-3xl font-bold text-gray-800">Nenhum Caixa Aberto</h2>
            <p className="text-gray-500 max-w-md">
              Você não possui nenhum caixa aberto ou vigente para a data de hoje. 
              Para registrar recebimentos corretamente, você precisa abrir um caixa para este período.
            </p>
            <Link to="/caixa">
              <Button size="lg">
                <Plus className="mr-2 h-5 w-5" />
                Gerenciar Caixas
              </Button>
            </Link>
          </div>
        )
      )}

      {activeTab === "conferencia" && <DailyCashCheckPage />}

      {activeTab === "acerto-motoboy" && <CourierSettlementPage />}
    </div>
  );
}

import { useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { couriersService } from "@/services/couriers.service";
import RouteEntryScreen from "@/components/courier-route/RouteEntryScreen";
import { loadCourierIdentity, saveCourierIdentity, type CourierIdentity } from "@/utils/courier-route-access";

/**
 * Link de entrada da rota aberta (`/rota/:token/entrar`): nome e telefone do motoboy.
 * Depois de aceitar (ou se a rota já tem motoboy) vai direto para a rota (`/rota/:token`).
 */
export default function PublicCourierRouteEntryPage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [identity] = useState<CourierIdentity>(() => loadCourierIdentity());
  const [entryError, setEntryError] = useState<string | null>(null);
  const routeUrl = `/rota/${token}`;

  const { data: route, isLoading, error } = useQuery({
    queryKey: ["public-route", token],
    queryFn: () => couriersService.getPublicRoute(token!),
    enabled: !!token,
    retry: 1,
  });

  const acceptMutation = useMutation({
    mutationFn: (nextIdentity: CourierIdentity) => couriersService.acceptPublicRoute(token!, nextIdentity),
    onSuccess: (data, nextIdentity) => {
      // Só para preencher o formulário da próxima rota (nome e telefone como no cadastro).
      saveCourierIdentity({
        name: data.courier?.name || nextIdentity.name,
        phone: data.courier?.phone || nextIdentity.phone,
      });
      setEntryError(null);
      queryClient.invalidateQueries({ queryKey: ["public-route", token] });
      toast.success(data.resumed ? "Rota retomada neste celular." : "Rota aceita! Boa entrega.");
      // A rota agora tem motoboy: abre completa pelo link (também ao recarregar).
      navigate(routeUrl, { replace: true });
    },
    onError: (err: unknown) => {
      setEntryError(err instanceof Error ? err.message : "Não foi possível entrar na rota.");
      queryClient.invalidateQueries({ queryKey: ["public-route", token] });
    },
  });

  if (isLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-4">
        <Loader2 className="mb-3 h-10 w-10 animate-spin text-emerald-600" />
        <p className="text-sm font-medium text-slate-600">Carregando rota de entregas...</p>
      </div>
    );
  }

  if (error || !route) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-4 text-center">
        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-red-100 text-red-600">
          <AlertTriangle className="h-7 w-7" />
        </div>
        <h1 className="mb-1 text-xl font-bold text-slate-800">Rota não encontrada ou expirada</h1>
        <p className="max-w-sm text-sm text-slate-500">
          Este link pode ter expirado (limite de 48 horas) ou foi digitado incorretamente.
        </p>
      </div>
    );
  }

  // A rota já tem motoboy: nada para preencher.
  if (route.access === "FULL") {
    return <Navigate to={routeUrl} replace />;
  }

  return (
    <RouteEntryScreen
      route={route}
      initialIdentity={identity}
      isSubmitting={acceptMutation.isPending}
      errorMessage={entryError}
      onSubmit={(next) => acceptMutation.mutate(next)}
    />
  );
}

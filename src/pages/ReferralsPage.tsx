import { useEffect, useState } from "react";
import { CopyReferralLinkButton } from "@/components/referrals/CopyReferralLinkButton";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Share2,
  Users,
  Clock,
  CheckCircle2,
  Wallet,
  Search,
  Save,
  Loader2,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import {
  referralsService,
  ReferralDiscountType,
  ReferralStatus,
  parseDecimalInput,
  parseIntegerInput,
  formatCurrencyFromNumber,
  formatPercentFromNumber,
  maskCurrencyInput,
  maskPercentInput,
  maskIntegerInput,
} from "@/services/referrals.service";

const formatBRL = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Number(value || 0),
  );

const formatDateTime = (iso?: string | null) => {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const statusMeta: Record<
  ReferralStatus,
  { label: string; className: string }
> = {
  PENDING: {
    label: "Pendente",
    className: "bg-amber-100 text-amber-800 border-amber-200",
  },
  REWARDED: {
    label: "Premiada",
    className: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  CANCELLED: {
    label: "Cancelada",
    className: "bg-rose-100 text-rose-800 border-rose-200",
  },
};

export default function ReferralsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [isActive, setIsActive] = useState(false);
  const [discountType, setDiscountType] = useState<ReferralDiscountType>("FIXED");
  const [discountValueStr, setDiscountValueStr] = useState("10,00");
  const [rewardValueStr, setRewardValueStr] = useState("10,00");
  const [minOrderValueStr, setMinOrderValueStr] = useState("0,00");
  const [maxRewardsStr, setMaxRewardsStr] = useState("10");

  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [searchTerm, setSearchTerm] = useState("");
  const [codesSearch, setCodesSearch] = useState("");

  const programQuery = useQuery({
    queryKey: ["referrals-program"],
    queryFn: referralsService.getProgram,
  });

  useEffect(() => {
    if (!programQuery.data) return;
    const p = programQuery.data;
    const nextType: ReferralDiscountType =
      p.referredDiscountType === "PERCENT" ? "PERCENT" : "FIXED";
    setIsActive(Boolean(p.isActive));
    setDiscountType(nextType);
    setDiscountValueStr(
      nextType === "PERCENT"
        ? formatPercentFromNumber(Number(p.referredDiscountValue || 0))
        : formatCurrencyFromNumber(Number(p.referredDiscountValue || 0)),
    );
    setRewardValueStr(formatCurrencyFromNumber(Number(p.referrerRewardValue || 0)));
    setMinOrderValueStr(formatCurrencyFromNumber(Number(p.minOrderValue || 0)));
    setMaxRewardsStr(String(Number(p.maxRewardsPerMonth ?? 0)));
  }, [programQuery.data]);

  const handleDiscountTypeChange = (nextType: ReferralDiscountType) => {
    if (nextType === discountType) return;
    setDiscountType(nextType);
    if (!discountValueStr.trim()) {
      setDiscountValueStr("");
      return;
    }
    const numeric = parseDecimalInput(discountValueStr);
    setDiscountValueStr(
      nextType === "PERCENT"
        ? formatPercentFromNumber(Math.min(100, numeric))
        : formatCurrencyFromNumber(numeric),
    );
  };

  const referralsQuery = useQuery({
    queryKey: ["referrals-list", statusFilter, searchTerm],
    queryFn: () =>
      referralsService.listReferrals({
        status: statusFilter,
        search: searchTerm.trim() || undefined,
        limit: 50,
      }),
  });

  const codesQuery = useQuery({
    queryKey: ["referrals-codes", codesSearch],
    queryFn: () => referralsService.listCodes(codesSearch.trim() || undefined),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const referredDiscountValue = parseDecimalInput(discountValueStr);
      const referrerRewardValue = parseDecimalInput(rewardValueStr);
      const minOrderValue = parseDecimalInput(minOrderValueStr);
      const maxRewardsPerMonth = parseIntegerInput(maxRewardsStr);

      if (discountType === "PERCENT" && referredDiscountValue > 100) {
        throw new Error("O desconto percentual não pode ultrapassar 100%.");
      }

      return referralsService.updateProgram({
        isActive,
        referredDiscountType: discountType,
        referredDiscountValue,
        referrerRewardValue,
        minOrderValue,
        maxRewardsPerMonth,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["referrals-program"] });
      toast({
        title: "Programa salvo!",
        description: "As regras do Indique e Ganhe foram atualizadas.",
      });
    },
    onError: (err: Error) => {
      toast({
        variant: "destructive",
        title: "Erro ao salvar",
        description: err.message || "Não foi possível salvar as configurações.",
      });
    },
  });

  const summary = referralsQuery.data?.summary;

  return (
    <div className="w-full min-w-0 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Share2 className="h-6 w-6 text-primary" />
            Indique e Ganhe
          </h1>
          <p className="text-sm text-muted-foreground">
            Premie quem indica novos clientes com saldo em R$ para usar nas próximas compras.
          </p>
        </div>
        <Badge variant={isActive ? "default" : "secondary"} className="w-fit">
          {isActive ? "Programa Ativo" : "Programa Desativado"}
        </Badge>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5 text-xs">
              <Users className="h-3.5 w-3.5" />
              Total de Indicações
            </CardDescription>
            <CardTitle className="text-2xl">{summary?.total ?? 0}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5 text-xs">
              <Clock className="h-3.5 w-3.5 text-amber-600" />
              Pendentes
            </CardDescription>
            <CardTitle className="text-2xl">{summary?.pending ?? 0}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5 text-xs">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              Premiadas
            </CardDescription>
            <CardTitle className="text-2xl">{summary?.rewarded ?? 0}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5 text-xs">
              <Wallet className="h-3.5 w-3.5 text-primary" />
              Saldo em Circulação
            </CardDescription>
            <CardTitle className="text-2xl">
              {formatBRL(summary?.totalCreditBalance ?? 0)}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Regras do programa */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-4">
            <div>
              <CardTitle className="text-base">Regras do Programa</CardTitle>
              <CardDescription>
                O desconto vale apenas na 1ª compra do indicado. O crédito de quem indicou é liberado quando o pedido é pago ou concluído.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Switch
                id="referral-active"
                checked={isActive}
                onCheckedChange={setIsActive}
              />
              <Label htmlFor="referral-active" className="cursor-pointer">
                {isActive ? "Ativo" : "Inativo"}
              </Label>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label>Tipo de desconto (1ª compra do amigo)</Label>
              <Select
                value={discountType}
                onValueChange={(v) => handleDiscountTypeChange(v as ReferralDiscountType)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="FIXED">Valor fixo (R$)</SelectItem>
                  <SelectItem value="PERCENT">Percentual (%)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="referred-discount-value">
                {discountType === "PERCENT"
                  ? "Desconto do amigo (%)"
                  : "Desconto do amigo (R$)"}
              </Label>
              <div className="relative">
                {discountType === "FIXED" && (
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground font-medium">
                    R$
                  </span>
                )}
                <Input
                  id="referred-discount-value"
                  type="text"
                  inputMode={discountType === "PERCENT" ? "decimal" : "numeric"}
                  value={discountValueStr}
                  onChange={(e) =>
                    setDiscountValueStr(
                      discountType === "PERCENT"
                        ? maskPercentInput(e.target.value)
                        : maskCurrencyInput(e.target.value),
                    )
                  }
                  placeholder={discountType === "PERCENT" ? "10" : "0,00"}
                  className={
                    discountType === "FIXED"
                      ? "pl-9 font-medium"
                      : "pr-9 font-medium"
                  }
                />
                {discountType === "PERCENT" && (
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground font-medium">
                    %
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="referrer-reward-value">
                Crédito para quem indicou (R$)
              </Label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground font-medium">
                  R$
                </span>
                <Input
                  id="referrer-reward-value"
                  type="text"
                  inputMode="numeric"
                  value={rewardValueStr}
                  onChange={(e) => setRewardValueStr(maskCurrencyInput(e.target.value))}
                  placeholder="0,00"
                  className="pl-9 font-medium"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="min-order-value">
                Pedido mínimo do indicado (R$)
              </Label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground font-medium">
                  R$
                </span>
                <Input
                  id="min-order-value"
                  type="text"
                  inputMode="numeric"
                  value={minOrderValueStr}
                  onChange={(e) => setMinOrderValueStr(maskCurrencyInput(e.target.value))}
                  placeholder="0,00"
                  className="pl-9 font-medium"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="max-rewards-month">
                Limite de prêmios por mês (0 = ilimitado)
              </Label>
              <Input
                id="max-rewards-month"
                type="text"
                inputMode="numeric"
                value={maxRewardsStr}
                onChange={(e) => setMaxRewardsStr(maskIntegerInput(e.target.value))}
                placeholder="0"
                className="font-medium"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button
              onClick={() => saveMutation.mutate()}
              disabled={saveMutation.isPending || programQuery.isLoading}
            >
              {saveMutation.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Salvar configurações
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Tabelas */}
      <Tabs defaultValue="referrals" className="space-y-4">
        <TabsList>
          <TabsTrigger value="referrals">Indicações</TabsTrigger>
          <TabsTrigger value="codes">Códigos &amp; Saldos</TabsTrigger>
        </TabsList>

        <TabsContent value="referrals" className="space-y-4 min-w-0">
          <Card className="overflow-hidden min-w-0">
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row flex-wrap gap-3 sm:items-center sm:justify-between min-w-0">
                <div className="relative min-w-0 flex-1 sm:max-w-sm">
                  <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    className="pl-9"
                    placeholder="Buscar por código, telefone ou cliente..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-full sm:w-52 shrink-0">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">Todos os status</SelectItem>
                    <SelectItem value="PENDING">Pendentes</SelectItem>
                    <SelectItem value="REWARDED">Premiadas</SelectItem>
                    <SelectItem value="CANCELLED">Canceladas</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent>
              {referralsQuery.isLoading ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  Carregando indicações...
                </div>
              ) : !referralsQuery.data?.data?.length ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  Nenhuma indicação encontrada.
                </div>
              ) : (
                <div className="w-full overflow-x-auto">
                  <table className="w-full min-w-[680px] text-sm">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th className="py-2 pr-3 font-medium">Data</th>
                        <th className="py-2 pr-3 font-medium">Código / Indicador</th>
                        <th className="py-2 pr-3 font-medium">Indicado</th>
                        <th className="py-2 pr-3 font-medium">Pedido</th>
                        <th className="py-2 pr-3 font-medium">Desc. Amigo</th>
                        <th className="py-2 pr-3 font-medium">Prêmio</th>
                        <th className="py-2 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {referralsQuery.data.data.map((item) => {
                        const meta = statusMeta[item.status] || statusMeta.PENDING;
                        return (
                          <tr key={item.id} className="border-b last:border-0">
                            <td className="py-2.5 pr-3 whitespace-nowrap text-xs text-muted-foreground">
                              {formatDateTime(item.createdAt)}
                            </td>
                            <td className="py-2.5 pr-3">
                              <div className="font-mono font-semibold text-xs">
                                {item.referralCode?.code || "-"}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {item.referralCode?.customerName || item.referrerPhone}
                              </div>
                            </td>
                            <td className="py-2.5 pr-3">
                              <div className="text-xs font-medium">
                                {item.order?.customerName || "-"}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {item.referredPhone}
                              </div>
                            </td>
                            <td className="py-2.5 pr-3 whitespace-nowrap">
                              {item.order ? (
                                <span>
                                  #{item.order.orderNumber} ({formatBRL(item.order.totalOrder)})
                                </span>
                              ) : (
                                "-"
                              )}
                            </td>
                            <td className="py-2.5 pr-3 whitespace-nowrap">
                              {formatBRL(item.referredDiscountApplied)}
                            </td>
                            <td className="py-2.5 pr-3 whitespace-nowrap font-medium text-emerald-700">
                              {formatBRL(item.referrerRewardAmount)}
                            </td>
                            <td className="py-2.5 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${meta.className}`}
                              >
                                {meta.label}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="codes" className="space-y-4 min-w-0">
          <Card className="overflow-hidden min-w-0">
            <CardHeader className="pb-3">
              <div className="relative max-w-sm">
                <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="pl-9"
                  placeholder="Buscar código, nome ou telefone..."
                  value={codesSearch}
                  onChange={(e) => setCodesSearch(e.target.value)}
                />
              </div>
            </CardHeader>
            <CardContent>
              {codesQuery.isLoading ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  Carregando códigos...
                </div>
              ) : !codesQuery.data?.length ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  Nenhum código gerado ainda.
                </div>
              ) : (
                <div className="w-full overflow-x-auto">
                  <table className="w-full min-w-[580px] text-sm">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th className="py-2 pr-3 font-medium">Código</th>
                        <th className="py-2 pr-3 font-medium">Cliente</th>
                        <th className="py-2 pr-3 font-medium">Indicações</th>
                        <th className="py-2 pr-3 font-medium">Total Ganho</th>
                        <th className="py-2 pr-3 font-medium">Usado</th>
                        <th className="py-2 pr-3 font-medium">Saldo Atual</th>
                        <th className="py-2 text-right font-medium">Link</th>
                      </tr>
                    </thead>
                    <tbody>
                      {codesQuery.data.map((c) => (
                        <tr key={c.id} className="border-b last:border-0">
                          <td className="py-2.5 pr-3 font-mono font-semibold">
                            {c.code}
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="font-medium">{c.customerName || "-"}</div>
                            <div className="text-xs text-muted-foreground">
                              {c.customerPhone}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3">{c._count?.referrals ?? c.totalReferrals ?? 0}</td>
                          <td className="py-2.5 pr-3">{formatBRL(c.totalEarned)}</td>
                          <td className="py-2.5 pr-3">{formatBRL(c.totalUsed)}</td>
                          <td className="py-2.5 pr-3 font-semibold text-emerald-700">
                            {formatBRL(c.creditBalance)}
                          </td>
                          <td className="py-2.5 text-right">
                            <CopyReferralLinkButton existingCode={c.code} phone={c.customerPhone} compact />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

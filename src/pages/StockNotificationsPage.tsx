import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { createStoreSocket } from "@/services/socket";
import {
  getStockNotifications,
  markStockNotificationAsNotified,
  deleteStockNotification,
  StockNotificationItem,
} from "@/services/stock-notifications.service";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  BellRing,
  Search,
  MessageCircle,
  CheckCircle2,
  Trash2,
  Package,
  Layers,
  ArrowUpRight,
  X,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { useSettings } from "@/hooks/useSettings";
import { buildImageUrl } from "@/utils/image-url";
import { useConfirm } from "@/components/page";

const PAGE_SIZE = 25;

export default function StockNotificationsPage() {
  const { confirm, confirmDialog } = useConfirm();
  const queryClient = useQueryClient();
  const { data: settings } = useSettings();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PENDING" | "NOTIFIED">("ALL");
  const [availabilityFilter, setAvailabilityFilter] = useState<"ALL" | "IN_STOCK" | "OUT_OF_STOCK">("ALL");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const loaderRef = useRef<HTMLDivElement>(null);

  const { data: notifications = [], isLoading, refetch } = useQuery({
    queryKey: ["stock-notifications"],
    queryFn: () => getStockNotifications(),
  });

  useEffect(() => {
    const socket = createStoreSocket();

    socket.on('stock_notification.new', () => {
      refetch();
    });

    socket.on('stock_notification.updated', () => {
      refetch();
    });

    socket.on('stock_notification.deleted', () => {
      refetch();
    });

    return () => {
      socket.disconnect();
    };
  }, [refetch]);

  const notifyMutation = useMutation({
    mutationFn: (id: string) => markStockNotificationAsNotified(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["stock-notifications"] });
      toast.success("Marcado como notificado com sucesso!");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteStockNotification(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["stock-notifications"] });
      toast.success("Solicitação removida com sucesso!");
    },
  });

  const handleOpenWhatsApp = (item: StockNotificationItem) => {
    const rawPhone = item.customerPhone.replace(/\D/g, "");
    const formattedPhone = rawPhone.length <= 11 ? `55${rawPhone}` : rawPhone;

    const storeName = settings?.storeName || "nossa loja";
    const itemType = item.isCombo ? "combo" : "produto";
    const productDesc = item.variationName && !item.isCombo
      ? `${item.productTitle} (${item.variationName})`
      : item.productTitle;

    const message = encodeURIComponent(
      `Olá ${item.customerName}! Tudo bem?\n\n` +
      `Boas notícias: o ${itemType} que você estava aguardando em ${storeName} (*${productDesc}*) já está disponível!\n\n` +
      `Acesse agora para garantir o seu antes que acabe! Qualquer dúvida estamos à disposição.`
    );

    const whatsappUrl = `https://wa.me/${formattedPhone}?text=${message}`;
    window.open(whatsappUrl, "_blank");

    if (item.status === "PENDING") {
      notifyMutation.mutate(item.id);
    }
  };

  const filteredItems = notifications.filter((item) => {
    const rawSearch = searchTerm.trim().toLowerCase();
    const cleanSearchPhone = rawSearch.replace(/\D/g, "");
    const cleanCustomerPhone = item.customerPhone.replace(/\D/g, "");

    const matchesName = item.customerName.toLowerCase().includes(rawSearch);
    const matchesPhone =
      item.customerPhone.toLowerCase().includes(rawSearch) ||
      (cleanSearchPhone.length > 0 && cleanCustomerPhone.includes(cleanSearchPhone));
    const matchesProduct =
      item.productTitle.toLowerCase().includes(rawSearch) ||
      (item.variationName && item.variationName.toLowerCase().includes(rawSearch));

    const matchesSearch = !rawSearch || matchesName || matchesPhone || matchesProduct;

    const matchesStatus =
      statusFilter === "ALL" || item.status === statusFilter;

    const matchesAvailability =
      availabilityFilter === "ALL" ||
      (availabilityFilter === "IN_STOCK" && item.isAvailable) ||
      (availabilityFilter === "OUT_OF_STOCK" && !item.isAvailable);

    return matchesSearch && matchesStatus && matchesAvailability;
  });

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [searchTerm, statusFilter, availabilityFilter]);

  const visibleItems = filteredItems.slice(0, visibleCount);
  const hasMore = visibleCount < filteredItems.length;

  useEffect(() => {
    const loader = loaderRef.current;
    if (!loader || !hasMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, filteredItems.length));
        }
      },
      { rootMargin: "300px" }
    );

    observer.observe(loader);

    const handleScroll = () => {
      const el = loaderRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.top <= window.innerHeight + 300) {
        setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, filteredItems.length));
      }
    };

    const mainEl = document.querySelector("main");
    if (mainEl) {
      mainEl.addEventListener("scroll", handleScroll, { passive: true });
    }
    window.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      observer.disconnect();
      if (mainEl) {
        mainEl.removeEventListener("scroll", handleScroll);
      }
      window.removeEventListener("scroll", handleScroll);
    };
  }, [hasMore, filteredItems.length]);

  const totalInStock = notifications.filter((n) => n.isAvailable && n.status === "PENDING").length;
  const totalPending = notifications.filter((n) => n.status === "PENDING").length;
  const hasFilters = Boolean(searchTerm || statusFilter !== "ALL" || availabilityFilter !== "ALL");

  const handleClearFilters = () => {
    setSearchTerm("");
    setStatusFilter("ALL");
    setAvailabilityFilter("ALL");
    setVisibleCount(PAGE_SIZE);
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Avise-me quando chegar</h1>
        <p className="text-sm text-muted-foreground">
          Acompanhe clientes interessados em itens esgotados e notifique-os via WhatsApp assim que o estoque estiver disponível.
        </p>
      </div>

      {/* Cards de Resumo */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-l-4 border-l-amber-500 shadow-sm">
          <CardHeader className="py-4">
            <CardDescription className="text-xs uppercase font-semibold">Total Pendente</CardDescription>
            <CardTitle className="text-2xl font-bold">{totalPending}</CardTitle>
          </CardHeader>
        </Card>

        <Card className="border-l-4 border-l-emerald-500 shadow-sm bg-emerald-50/20">
          <CardHeader className="py-4">
            <CardDescription className="text-xs uppercase font-semibold text-emerald-700">
              Prontos para Notificar (Com Estoque)
            </CardDescription>
            <CardTitle className="text-2xl font-bold text-emerald-600">
              {totalInStock}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card className="border-l-4 border-l-blue-500 shadow-sm">
          <CardHeader className="py-4">
            <CardDescription className="text-xs uppercase font-semibold">Total Geral de Pedidos</CardDescription>
            <CardTitle className="text-2xl font-bold">{notifications.length}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Toolbar / Filtros exatamente como em Pedidos */}
      <div className="flex flex-col sm:flex-row items-center gap-3 bg-white/70 backdrop-blur-md p-4 rounded-2xl border border-slate-200/60 shadow-sm">
        {/* Input de Busca de Cliente ou Telefone */}
        <div className="relative w-full sm:flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
          <Input
            type="text"
            placeholder="Buscar por cliente ou telefone..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10 h-11 border-slate-200 focus-visible:ring-violet-600 rounded-xl font-medium placeholder:text-slate-400"
          />
        </div>

        {/* Dropdown de Status */}
        <div className="w-full sm:w-48">
          <Select
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as any)}
          >
            <SelectTrigger className="h-11 border-slate-200 focus:ring-violet-600 rounded-xl font-semibold text-slate-700">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="ALL" className="font-semibold rounded-md">Todos os status</SelectItem>
              <SelectItem value="PENDING" className="font-semibold rounded-md">Pendentes</SelectItem>
              <SelectItem value="NOTIFIED" className="font-semibold rounded-md">Notificados</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Dropdown de Estoque */}
        <div className="w-full sm:w-52">
          <Select
            value={availabilityFilter}
            onValueChange={(v) => setAvailabilityFilter(v as any)}
          >
            <SelectTrigger className="h-11 border-slate-200 focus:ring-emerald-600 rounded-xl font-semibold text-slate-700">
              <SelectValue placeholder="Status de Estoque" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="ALL" className="font-semibold rounded-md">Todo estoque</SelectItem>
              <SelectItem value="IN_STOCK" className="font-semibold rounded-md">🟢 Em Estoque (&gt; 0)</SelectItem>
              <SelectItem value="OUT_OF_STOCK" className="font-semibold rounded-md">🔴 Sem Estoque (0)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {hasFilters && (
          <Button
            variant="ghost"
            onClick={handleClearFilters}
            className="h-11 px-3 text-slate-500 hover:bg-slate-100 hover:text-slate-700 rounded-xl transition-colors sm:ml-auto shrink-0"
            title="Limpar Filtros"
          >
            <X className="h-4 w-4 mr-2" />
            Limpar
          </Button>
        )}
      </div>

      {/* Conteúdo: Mobile Cards vs Desktop Table */}
      {isLoading ? (
        <div className="py-12 text-center text-muted-foreground flex flex-col items-center justify-center gap-2 bg-card rounded-2xl border">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          Carregando lista de espera...
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="py-12 text-center text-muted-foreground flex flex-col items-center justify-center gap-2 bg-card rounded-2xl border">
          <Package className="h-8 w-8 opacity-40" />
          Nenhuma solicitação de aviso encontrada.
        </div>
      ) : (
        <>
          {/* Mobile Grid View (Cards Padronizados) */}
          <div className="grid md:hidden gap-3">
            {visibleItems.map((item) => {
              const isReadyToNotify = item.isAvailable;

              return (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl border border-slate-200/60 p-4 shadow-xs flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {item.productImage ? (
                        <img
                          src={buildImageUrl(item.productImage)}
                          alt={item.productTitle}
                          className="h-12 w-12 rounded-xl object-cover border shrink-0"
                        />
                      ) : (
                        <div className="h-12 w-12 rounded-xl bg-slate-100 border flex items-center justify-center text-slate-500 shrink-0">
                          <Package className="h-5 w-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <span className="font-bold text-sm leading-tight text-slate-900 line-clamp-2 block">
                          {item.productTitle}
                        </span>
                        {item.variationName && (
                          <span className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5 font-medium truncate">
                            <Layers className="h-3 w-3 shrink-0" />
                            {item.variationName}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0">
                      {item.status === "NOTIFIED" ? (
                        <Badge variant="outline" className="text-blue-700 border-blue-200 bg-blue-50 text-xs px-2 py-0.5">
                          <CheckCircle2 className="h-3 w-3 mr-1" />
                          Notificado
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-amber-700 border-amber-200 bg-amber-50 text-xs px-2 py-0.5">
                          Aguardando
                        </Badge>
                      )}
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 rounded-xl flex items-center justify-between gap-2 border border-slate-100 text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">{item.customerName}</div>
                      <div className="text-slate-500 font-mono text-xs mt-0.5">{item.customerPhone}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-xs text-slate-500 uppercase font-bold tracking-wider block mb-0.5">
                        Estoque
                      </span>
                      {item.currentStock > 0 ? (
                        <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100 font-semibold text-xs border border-emerald-200 px-2 py-0.5">
                          🟢 {item.currentStock} un
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-slate-500 font-normal text-xs px-2 py-0.5">
                          🔴 Esgotado
                        </Badge>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 text-xs text-slate-500">
                    <span>
                      {new Date(item.createdAt).toLocaleDateString("pt-BR", {
                        day: "2-digit",
                        month: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        disabled={!isReadyToNotify}
                        onClick={() => handleOpenWhatsApp(item)}
                        className={`h-9 px-3 gap-1.5 text-xs font-bold rounded-xl ${
                          isReadyToNotify
                            ? "bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shadow-xs"
                            : "bg-muted text-muted-foreground opacity-50 cursor-not-allowed"
                        }`}
                      >
                        <MessageCircle className="h-4 w-4" />
                        WhatsApp
                        <ArrowUpRight className="h-3 w-3 opacity-70" />
                      </Button>

                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9 rounded-xl text-slate-500 hover:text-destructive hover:bg-rose-50"
                        onClick={async () => {
                          if (await confirm({ title: "Remover este aviso?", confirmLabel: "Remover", destructive: true })) {
                            deleteMutation.mutate(item.id);
                          }
                        }}
                        title="Remover solicitação"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block rounded-2xl border bg-card overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <Table className="min-w-[900px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>Produto / Variação</TableHead>
                    <TableHead>Cliente / WhatsApp</TableHead>
                    <TableHead className="text-center">Estoque Atual</TableHead>
                    <TableHead className="text-center">Status</TableHead>
                    <TableHead>Data</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleItems.map((item) => {
                    const isReadyToNotify = item.isAvailable;

                    return (
                      <TableRow key={item.id} className="hover:bg-muted/50">
                        <TableCell>
                          <div className="flex items-center gap-3">
                            {item.productImage ? (
                              <img
                                src={buildImageUrl(item.productImage)}
                                alt={item.productTitle}
                                className="h-12 w-12 rounded-md object-cover border min-w-12 min-h-12 block"
                              />
                            ) : (
                              <div className="h-12 w-12 rounded-md bg-muted border flex items-center justify-center text-muted-foreground text-xs min-w-12 min-h-12">
                                <Package className="h-5 w-5" />
                              </div>
                            )}
                            <div className="flex flex-col">
                              <span className="font-bold text-sm leading-tight text-foreground">{item.productTitle}</span>
                              {item.variationName && (
                                <span className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5 font-medium">
                                  <Layers className="h-3 w-3" />
                                  {item.variationName}
                                </span>
                              )}
                            </div>
                          </div>
                        </TableCell>

                        <TableCell>
                          <div className="font-semibold text-sm text-foreground">{item.customerName}</div>
                          <div className="text-xs text-muted-foreground">{item.customerPhone}</div>
                        </TableCell>

                        <TableCell className="text-center">
                          {item.currentStock > 0 ? (
                            <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100 font-semibold text-xs border border-emerald-200">
                              {item.currentStock} un disp.
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="text-muted-foreground font-normal text-xs">
                              Esgotado (0)
                            </Badge>
                          )}
                        </TableCell>

                        <TableCell className="text-center">
                          {item.status === "NOTIFIED" ? (
                            <Badge variant="outline" className="text-blue-700 border-blue-200 bg-blue-50">
                              <CheckCircle2 className="h-3 w-3 mr-1" />
                              Notificado
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-amber-700 border-amber-200 bg-amber-50">
                              Aguardando
                            </Badge>
                          )}
                        </TableCell>

                        <TableCell className="text-xs text-muted-foreground">
                          {new Date(item.createdAt).toLocaleDateString("pt-BR", {
                            day: "2-digit",
                            month: "2-digit",
                            year: "2-digit",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </TableCell>

                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              size="sm"
                              disabled={!isReadyToNotify}
                              onClick={() => handleOpenWhatsApp(item)}
                              className={`gap-1.5 text-xs font-bold ${
                                isReadyToNotify
                                  ? "bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                                  : "bg-muted text-muted-foreground opacity-50 cursor-not-allowed"
                              }`}
                              title={
                                isReadyToNotify
                                  ? "Abrir WhatsApp com mensagem pronta"
                                  : "Estoque ainda zerado"
                              }
                            >
                              <MessageCircle className="h-4 w-4" />
                              WhatsApp
                              <ArrowUpRight className="h-3 w-3 opacity-70" />
                            </Button>

                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-muted-foreground hover:text-destructive"
                              onClick={async () => {
                                if (await confirm({ title: "Remover este aviso?", confirmLabel: "Remover", destructive: true })) {
                                  deleteMutation.mutate(item.id);
                                }
                              }}
                              title="Remover solicitação"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </div>

          {/* Rodapé de Paginação / Infinite Scroll */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 py-3 px-1 text-xs text-muted-foreground">
            <span>
              Mostrando <strong className="text-foreground">{visibleItems.length}</strong> de{" "}
              <strong className="text-foreground">{filteredItems.length}</strong>{" "}
              {filteredItems.length === 1 ? "solicitação" : "solicitações"}
            </span>
            {!hasMore && filteredItems.length > PAGE_SIZE && (
              <span className="text-emerald-600 font-medium flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Todas as solicitações foram carregadas
              </span>
            )}
          </div>

          {/* Loader do Scroll Infinito */}
          {hasMore && (
            <div ref={loaderRef} className="py-6 flex flex-col items-center justify-center gap-2">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
              <span className="text-xs text-muted-foreground font-medium">Carregando mais solicitações...</span>
            </div>
          )}
        </>
      )}
      {confirmDialog}
    </div>
  );
}

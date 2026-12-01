import { useState, useEffect, useMemo } from "react";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import { Courier, couriersService } from "@/services/couriers.service";
import { formatCurrency, formatPhone } from "@/utils/formatters";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Loader2,
  Plus,
  Phone,
  Eye,
  Banknote,
  Pencil,
  Bike,
  Search,
  LayoutGrid,
  List,
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const getInitials = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "MB";
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const AVATAR_PALETTES = [
  "bg-indigo-100 text-indigo-700 border-indigo-200",
  "bg-violet-100 text-violet-700 border-violet-200",
  "bg-sky-100 text-sky-700 border-sky-200",
  "bg-emerald-100 text-emerald-700 border-emerald-200",
  "bg-amber-100 text-amber-700 border-amber-200",
  "bg-rose-100 text-rose-700 border-rose-200",
];

const getAvatarStyle = (name: string) => {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_PALETTES[Math.abs(hash) % AVATAR_PALETTES.length];
};

export default function CouriersPage() {
  const [couriers, setCouriers] = useState<Courier[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [viewMode, setViewMode] = useState<"cards" | "list">(() => {
    return (localStorage.getItem("couriers-view-mode") as "cards" | "list") || "cards";
  });
  const [isNewOpen, setIsNewOpen] = useState(false);
  const [isPayOpen, setIsPayOpen] = useState(false);

  // Novo Motoboy form
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");

  // Editar Motoboy form
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editCourier, setEditCourier] = useState<Courier | null>(null);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editIsActive, setEditIsActive] = useState(true);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Pagar Motoboy form
  const [selectedCourier, setSelectedCourier] = useState<Courier | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payDesc, setPayDesc] = useState("");
  const [isPaying, setIsPaying] = useState(false);

  const loadCouriers = async () => {
    setLoading(true);
    try {
      const data = await couriersService.getCouriers();
      setCouriers(data);
    } catch (error) {
      toast.error("Erro ao carregar motoboys");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCouriers();
  }, []);

  const handleToggleView = (mode: "cards" | "list") => {
    setViewMode(mode);
    localStorage.setItem("couriers-view-mode", mode);
  };

  const filteredCouriers = useMemo(() => {
    if (!searchTerm.trim()) return couriers;
    const term = searchTerm.toLowerCase();
    const cleanTerm = term.replace(/\D/g, "");
    return couriers.filter((c) => {
      const nameMatch = c.name.toLowerCase().includes(term);
      const phoneMatch = cleanTerm && c.phone && c.phone.replace(/\D/g, "").includes(cleanTerm);
      return nameMatch || phoneMatch;
    });
  }, [couriers, searchTerm]);

  const stats = useMemo(() => {
    const total = couriers.length;
    const active = couriers.filter((c) => c.isActive).length;
    const totalPendingBalance = couriers.reduce((acc, c) => acc + (c.balance > 0 ? c.balance : 0), 0);
    const withPendingBalance = couriers.filter((c) => c.balance > 0).length;
    return { total, active, totalPendingBalance, withPendingBalance };
  }, [couriers]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await couriersService.createCourier({ name: newName, phone: newPhone });
      toast.success("Motoboy cadastrado com sucesso");
      setIsNewOpen(false);
      setNewName("");
      setNewPhone("");
      loadCouriers();
    } catch (error) {
      toast.error("Erro ao cadastrar motoboy");
    }
  };

  const openEditModal = (courier: Courier) => {
    setEditCourier(courier);
    setEditName(courier.name);
    setEditPhone(formatPhone(courier.phone));
    setEditIsActive(courier.isActive ?? true);
    setIsEditOpen(true);
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editCourier || isSavingEdit) return;
    try {
      setIsSavingEdit(true);
      await couriersService.updateCourier(editCourier.id, {
        name: editName,
        phone: editPhone,
        isActive: editIsActive,
      });
      toast.success("Motoboy atualizado com sucesso");
      setIsEditOpen(false);
      setEditCourier(null);
      loadCouriers();
    } catch (error: any) {
      toast.error(error.message || "Erro ao atualizar motoboy");
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourier || isPaying) return;
    try {
      setIsPaying(true);
      const amount = parseFloat(payAmount);
      if (isNaN(amount) || amount <= 0) {
        toast.error("Valor inválido");
        setIsPaying(false);
        return;
      }

      await couriersService.payCourier({
        courierId: selectedCourier.id,
        amount,
        description: payDesc || undefined,
      });
      toast.success("Pagamento registrado com sucesso!");
      setIsPayOpen(false);
      setPayAmount("");
      setPayDesc("");
      loadCouriers();
    } catch (error: any) {
      toast.error(error.message || "Erro ao pagar motoboy");
    } finally {
      setIsPaying(false);
    }
  };

  return (
    <div className="w-full min-w-0 space-y-5 pb-12">
      {/* Header com título, subtítulo e ações */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100 shadow-2xs">
              <Bike className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">Motoboys</h1>
              <p className="text-xs sm:text-sm text-slate-500 font-medium">
                Cadastre motoboys, gerencie taxas e acerte os pagamentos.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link to="/financeiro/atual/acerto-motoboy">
            <Button variant="outline" size="sm" className="h-9 font-semibold text-slate-700 border-slate-200 hover:bg-slate-100 hover:text-slate-900">
              Acerto do Dia
            </Button>
          </Link>
          <Button onClick={() => setIsNewOpen(true)} size="sm" className="h-9 bg-indigo-600 hover:bg-indigo-700 font-bold shadow-2xs">
            <Plus className="w-4 h-4 mr-1.5" /> Novo Motoboy
          </Button>
        </div>
      </div>

      {/* Cards de Métricas / Resumo compactos */}
      {!loading && couriers.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full min-w-0">
          <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-2xs">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Cadastrados</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-black text-slate-900">{stats.total}</span>
              <span className="text-xs font-medium text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
                {stats.active} ativo{stats.active !== 1 ? "s" : ""}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-3.5 shadow-2xs">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">Total a Pagar</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-black text-amber-700">{formatCurrency(stats.totalPendingBalance)}</span>
              <span className="text-xs font-medium text-amber-700">em taxas acumuladas</span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-2xs">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Com Saldo Pendente</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-xl font-black text-slate-900">{stats.withPendingBalance}</span>
              <span className="text-xs font-medium text-slate-500">de {stats.total} motoboy(s)</span>
            </div>
          </div>
        </div>
      )}

      {/* Barra de Busca e Alternância de Visualização */}
      {!loading && couriers.length > 0 && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 w-full min-w-0">
          <div className="relative w-full max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              type="text"
              placeholder="Buscar por nome ou telefone..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 h-9 text-xs sm:text-sm bg-white border-slate-200"
            />
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3">
            {searchTerm && (
              <p className="text-xs text-slate-500 font-medium">
                {filteredCouriers.length} de {couriers.length}
              </p>
            )}
            <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5 shadow-2xs">
              <button
                type="button"
                onClick={() => handleToggleView("cards")}
                className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                  viewMode === "cards" ? "bg-slate-100 text-slate-900 shadow-2xs font-bold" : "text-slate-400 hover:text-slate-700"
                }`}
                title="Visualização em cards"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleToggleView("list")}
                className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors ${
                  viewMode === "list" ? "bg-slate-100 text-slate-900 shadow-2xs font-bold" : "text-slate-400 hover:text-slate-700"
                }`}
                title="Visualização em lista"
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Conteúdo Principal */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3 text-slate-500">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
          <p className="text-sm font-medium">Carregando motoboys...</p>
        </div>
      ) : viewMode === "cards" ? (
        /* Visualização em Cards compactos (2 colunas em md/lg, 3 colunas em xl, 4 em 2xl) */
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3.5 w-full min-w-0">
          {filteredCouriers.map((courier) => {
            const hasPendingBalance = courier.balance > 0;
            return (
              <Card
                key={courier.id}
                data-testid={`courier-card-${courier.id}`}
                className="group min-w-0 rounded-xl border border-slate-200/80 bg-white shadow-2xs transition-all duration-200 hover:border-slate-300 hover:shadow-xs"
              >
                <CardContent className="p-4 space-y-3">
                  {/* Linha 1: Avatar + Nome + Telefone + Saldo à direita */}
                  <div className="flex items-start justify-between gap-3 min-w-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border text-xs font-black tracking-tight ${getAvatarStyle(
                          courier.name,
                        )}`}
                      >
                        {getInitials(courier.name)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3
                            className="truncate text-sm font-bold text-slate-900 group-hover:text-indigo-600 transition-colors"
                            title={courier.name}
                          >
                            {courier.name}
                          </h3>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              courier.isActive
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200/60"
                                : "bg-slate-100 text-slate-500 border border-slate-200"
                            }`}
                          >
                            {courier.isActive ? "Ativo" : "Inativo"}
                          </span>
                        </div>
                        {courier.phone ? (
                          <a
                            href={`tel:${courier.phone.replace(/\D/g, "")}`}
                            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 transition-colors"
                          >
                            <Phone className="h-3 w-3 text-slate-400 shrink-0" />
                            <span className="truncate">{formatPhone(courier.phone)}</span>
                          </a>
                        ) : (
                          <span className="text-xs text-slate-400">Sem telefone</span>
                        )}
                      </div>
                    </div>

                    {/* Saldo integrado no cabeçalho (sem card amarelo gigante no meio) */}
                    <div className="shrink-0 text-right">
                      <span className={`block text-[11px] font-medium ${hasPendingBalance ? "text-amber-800 font-semibold" : "text-slate-400"}`}>
                        {hasPendingBalance ? "Saldo a pagar" : "Saldo zerado"}
                      </span>
                      <span
                        className={`text-base font-black tracking-tight ${
                          hasPendingBalance ? "text-amber-700" : "text-slate-400 font-bold"
                        }`}
                      >
                        {formatCurrency(courier.balance)}
                      </span>
                    </div>
                  </div>

                  {/* Linha 2: Ações compactas e proporcionais */}
                  <div className="flex items-center gap-1.5 border-t border-slate-100 pt-2.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg"
                      onClick={() => openEditModal(courier)}
                      title="Editar motoboy"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>

                    <Link to={`/motoboys/${courier.id}`} className="flex-1 min-w-0">
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full h-8 text-xs font-semibold gap-1.5 text-slate-700 border-slate-200 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Eye className="h-3 w-3 text-slate-400" />
                        Detalhes
                      </Button>
                    </Link>

                    <Button
                      variant="default"
                      size="sm"
                      className={`h-8 flex-1 min-w-0 text-xs font-semibold gap-1.5 transition-colors ${
                        hasPendingBalance
                          ? "bg-indigo-600 hover:bg-indigo-700 text-white shadow-2xs"
                          : "bg-slate-100 text-slate-400 hover:bg-slate-100 cursor-not-allowed border border-slate-200/50"
                      }`}
                      onClick={() => {
                        setSelectedCourier(courier);
                        setPayAmount(courier.balance > 0 ? courier.balance.toString() : "");
                        setIsPayOpen(true);
                      }}
                      disabled={!hasPendingBalance}
                    >
                      <Banknote className="h-3 w-3" />
                      Pagar
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        /* Visualização em Lista/Tabela limpa e moderna */
        <div className="rounded-xl border border-slate-200/80 bg-white shadow-2xs overflow-hidden w-full min-w-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50/70 hover:bg-slate-50/70">
                <TableHead className="text-xs font-bold text-slate-700">Entregador</TableHead>
                <TableHead className="text-xs font-bold text-slate-700">Telefone</TableHead>
                <TableHead className="text-xs font-bold text-slate-700">Status</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 text-right">Saldo</TableHead>
                <TableHead className="text-xs font-bold text-slate-700 text-right w-44">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredCouriers.map((courier) => {
                const hasPendingBalance = courier.balance > 0;
                return (
                  <TableRow key={courier.id} data-testid={`courier-row-${courier.id}`} className="hover:bg-slate-50/60">
                    <TableCell className="py-3">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-xs font-black tracking-tight ${getAvatarStyle(
                            courier.name,
                          )}`}
                        >
                          {getInitials(courier.name)}
                        </div>
                        <span className="font-bold text-sm text-slate-900">{courier.name}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-slate-500 py-3">
                      {courier.phone ? (
                        <a href={`tel:${courier.phone.replace(/\D/g, "")}`} className="hover:text-slate-800 transition-colors">
                          {formatPhone(courier.phone)}
                        </a>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="py-3">
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          courier.isActive
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200/60"
                            : "bg-slate-100 text-slate-500 border border-slate-200"
                        }`}
                      >
                        <span
                          className={`mr-1.5 h-1.5 w-1.5 rounded-full ${
                            courier.isActive ? "bg-emerald-500" : "bg-slate-400"
                          }`}
                        />
                        {courier.isActive ? "Ativo" : "Inativo"}
                      </span>
                    </TableCell>
                    <TableCell className="text-right py-3">
                      <span
                        className={`text-sm font-black ${
                          hasPendingBalance ? "text-amber-700" : "text-slate-400 font-bold"
                        }`}
                      >
                        {formatCurrency(courier.balance)}
                      </span>
                    </TableCell>
                    <TableCell className="text-right py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md"
                          onClick={() => openEditModal(courier)}
                          title="Editar motoboy"
                        >
                          <Pencil className="h-3 w-3" />
                        </Button>
                        <Link to={`/motoboys/${courier.id}`}>
                          <Button variant="outline" size="sm" className="h-7 px-2 text-xs font-semibold text-slate-700 border-slate-200 hover:bg-slate-100 hover:text-slate-900">
                            Detalhes
                          </Button>
                        </Link>
                        <Button
                          size="sm"
                          className={`h-7 px-2.5 text-xs font-semibold ${
                            hasPendingBalance
                              ? "bg-indigo-600 hover:bg-indigo-700 text-white"
                              : "bg-slate-100 text-slate-400 hover:bg-slate-100 cursor-not-allowed"
                          }`}
                          onClick={() => {
                            setSelectedCourier(courier);
                            setPayAmount(courier.balance > 0 ? courier.balance.toString() : "");
                            setIsPayOpen(true);
                          }}
                          disabled={!hasPendingBalance}
                        >
                          Pagar
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Estados Vazios */}
      {!loading && filteredCouriers.length === 0 && couriers.length > 0 && (
        <div className="bg-slate-50 p-8 rounded-xl text-center border border-dashed border-slate-200">
          <p className="text-slate-600 font-medium text-sm">Nenhum motoboy encontrado para "{searchTerm}".</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSearchTerm("")}
            className="mt-3 text-xs border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-slate-900"
          >
            Limpar busca
          </Button>
        </div>
      )}

      {!loading && couriers.length === 0 && (
        <div className="bg-slate-50 p-12 rounded-xl text-center border border-dashed border-slate-200">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 mb-3">
            <Bike className="h-6 w-6" />
          </div>
          <h3 className="text-base font-bold text-slate-800">Nenhum motoboy cadastrado</h3>
          <p className="text-slate-500 text-sm mt-1 max-w-sm mx-auto">
            Cadastre seus entregadores para acompanhar entregas, calcular taxas e controlar os pagamentos.
          </p>
          <Button
            onClick={() => setIsNewOpen(true)}
            className="mt-4 bg-indigo-600 hover:bg-indigo-700 text-xs font-bold"
          >
            <Plus className="w-4 h-4 mr-1.5" /> Cadastrar Primeiro Motoboy
          </Button>
        </div>
      )}

      {/* Modal Novo Motoboy */}
      <Dialog open={isNewOpen} onOpenChange={setIsNewOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Novo Motoboy</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4 pt-4">
            <div>
              <label className="text-sm font-semibold mb-1 block">Nome</label>
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nome do entregador"
                required
              />
            </div>
            <div>
              <label className="text-sm font-semibold mb-1 block">Telefone / WhatsApp</label>
              <Input
                type="text"
                autoComplete="tel"
                value={newPhone}
                onChange={(e) => setNewPhone(formatPhone(e.target.value))}
                required
                placeholder="(11) 99999-9999"
                maxLength={15}
              />
            </div>
            <Button type="submit" className="w-full bg-indigo-600 hover:bg-indigo-700">
              Salvar
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Editar Motoboy */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar Motoboy</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleUpdate} className="space-y-4 pt-4">
            <div>
              <label className="text-sm font-semibold mb-1 block">Nome</label>
              <Input value={editName} onChange={(e) => setEditName(e.target.value)} required />
            </div>
            <div>
              <label className="text-sm font-semibold mb-1 block">Telefone / WhatsApp</label>
              <Input
                type="text"
                autoComplete="tel"
                value={editPhone}
                onChange={(e) => setEditPhone(formatPhone(e.target.value))}
                required
                placeholder="(11) 99999-9999"
                maxLength={15}
              />
            </div>
            <div className="flex items-center gap-2 pt-2">
              <input
                type="checkbox"
                id="editIsActive"
                checked={editIsActive}
                onChange={(e) => setEditIsActive(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
              />
              <label htmlFor="editIsActive" className="text-sm font-medium text-slate-700 cursor-pointer">
                Motoboy Ativo
              </label>
            </div>
            <Button
              type="submit"
              disabled={isSavingEdit}
              className="w-full bg-indigo-600 hover:bg-indigo-700"
            >
              {isSavingEdit ? "Salvando..." : "Salvar Alterações"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Pagar Motoboy */}
      <Dialog open={isPayOpen} onOpenChange={setIsPayOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-1.5rem)] overflow-y-auto rounded-2xl p-5 sm:w-full sm:rounded-lg sm:p-6">
          <DialogHeader>
            <DialogTitle>Pagar {selectedCourier?.name}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handlePay} className="space-y-4 pt-4">
            <div className="bg-amber-50 p-3.5 rounded-xl border border-amber-100 flex justify-between items-center">
              <span className="text-sm font-semibold text-amber-800">Saldo a Pagar:</span>
              <span className="text-lg font-black text-amber-900">
                {selectedCourier ? formatCurrency(selectedCourier.balance) : formatCurrency(0)}
              </span>
            </div>

            <div>
              <label className="text-sm font-semibold mb-1 block">Valor a Pagar (R$)</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground font-medium">
                  R$
                </span>
                <Input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={
                    payAmount !== ""
                      ? new Intl.NumberFormat("pt-BR", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        }).format(Number(payAmount))
                      : ""
                  }
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, "");
                    setPayAmount(digits ? (Number(digits) / 100).toString() : "");
                  }}
                  className="h-11 pl-9 sm:h-10"
                  placeholder="0,00"
                  required
                />
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Este valor será descontado do saldo e lançado no Caixa atual como Saída (Motoboy / Frete).
              </p>
            </div>
            <div>
              <label className="text-sm font-semibold mb-1 block">Descrição (Opcional)</label>
              <Input
                value={payDesc}
                onChange={(e) => setPayDesc(e.target.value)}
                placeholder="Ex: Acerto da semana"
                className="h-11 sm:h-10"
              />
            </div>
            <Button
              type="submit"
              disabled={isPaying}
              className="h-11 w-full bg-indigo-600 hover:bg-indigo-700 sm:h-10"
            >
              {isPaying ? "Confirmando..." : "Confirmar Pagamento"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

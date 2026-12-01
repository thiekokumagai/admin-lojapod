import { useState } from "react";
import { Bike, Loader2, MapPin, Users, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatPhone } from "@/utils/formatters";
import type { CourierIdentity } from "@/utils/courier-route-access";

export interface RoutePreview {
  status: "OPEN" | "ASSIGNED";
  amount: number;
  store?: { name?: string | null } | null;
  courier?: { name?: string | null } | null;
  orders: Array<{ id: string; status: string; neighborhood?: string | null; city?: string | null }>;
}

interface RouteEntryScreenProps {
  route: RoutePreview;
  initialIdentity: CourierIdentity;
  isSubmitting: boolean;
  errorMessage?: string | null;
  onSubmit: (identity: CourierIdentity) => void;
}

const formatMoney = (value: number) => `R$ ${Number(value || 0).toFixed(2).replace(".", ",")}`;

/**
 * Prévia da rota (sem dados dos clientes) + "Nome e telefone" para entrar.
 * Rota aberta: quem entrar primeiro fica com ela. Rota já aceita: só o mesmo motoboy entra (troca de celular).
 */
export default function RouteEntryScreen({
  route,
  initialIdentity,
  isSubmitting,
  errorMessage,
  onSubmit,
}: RouteEntryScreenProps) {
  const [name, setName] = useState(initialIdentity.name);
  const [phone, setPhone] = useState(formatPhone(initialIdentity.phone));
  const isOpen = route.status === "OPEN";
  const activeOrders = route.orders.filter((o) => o.status !== "CANCELLED");

  // Bairros na ordem da rota, sem repetir
  const neighborhoods = activeOrders.reduce<string[]>((acc, o) => {
    const label = [o.neighborhood, o.city].filter(Boolean).join(" - ");
    if (label && !acc.includes(label)) acc.push(label);
    return acc;
  }, []);

  const phoneDigits = phone.replace(/\D/g, "");
  const canSubmit = name.trim().length >= 2 && phoneDigits.length >= 10 && !isSubmitting;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    onSubmit({ name: name.trim(), phone });
  };

  return (
    <div className="min-h-screen bg-slate-100 pb-16">
      <header className="bg-slate-900 text-white px-4 py-4 sticky top-0 z-20 shadow-md">
        <div className="max-w-xl mx-auto flex items-center gap-2">
          <div className="w-9 h-9 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
            <Bike className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-slate-400 font-medium">{route.store?.name || "Rota de Entrega"}</div>
            <div className="text-base font-bold leading-tight">
              {isOpen ? "Rota disponível" : `Rota de ${route.courier?.name || "outro motoboy"}`}
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-xl mx-auto p-4 space-y-4">
        <Card className="border-none shadow-sm bg-white">
          <CardContent className="p-4 space-y-3">
            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="bg-slate-50 border border-slate-100 rounded-lg p-2.5">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">Taxa</span>
                <span className="text-lg font-black text-emerald-700">{formatMoney(route.amount)}</span>
              </div>
              <div className="bg-slate-50 border border-slate-100 rounded-lg p-2.5">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">Paradas</span>
                <span className="text-lg font-black text-slate-900">{activeOrders.length}</span>
              </div>
            </div>

            {neighborhoods.length > 0 && (
              <div className="text-xs text-slate-600 space-y-1">
                <span className="font-semibold text-slate-700 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" /> Bairros
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {neighborhoods.map((n) => (
                    <span key={n} className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5">
                      {n}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-none shadow-sm bg-white">
          <CardContent className="p-4">
            <form onSubmit={handleSubmit} className="space-y-3" aria-label="Entrar na rota">
              <div className="flex items-start gap-2 text-sm text-slate-700">
                {isOpen ? (
                  <Users className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" />
                ) : (
                  <UserCheck className="w-4 h-4 mt-0.5 text-slate-500 shrink-0" />
                )}
                <p>
                  {isOpen
                    ? "Informe seu nome e telefone para pegar esta rota. O primeiro que aceitar fica com ela."
                    : "Se esta rota é sua e você trocou de celular, entre com o mesmo nome e telefone."}
                </p>
              </div>

              <div className="space-y-1">
                <Label htmlFor="courier-name">Nome</Label>
                <Input
                  id="courier-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                  placeholder="Seu nome"
                  maxLength={80}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="courier-phone">Telefone / WhatsApp</Label>
                <Input
                  id="courier-phone"
                  value={phone}
                  onChange={(e) => setPhone(formatPhone(e.target.value))}
                  autoComplete="tel"
                  inputMode="tel"
                  placeholder="(66) 99999-9999"
                  maxLength={15}
                />
              </div>

              {errorMessage && (
                <p role="alert" className="text-sm font-medium text-red-600">
                  {errorMessage}
                </p>
              )}

              <Button
                type="submit"
                disabled={!canSubmit}
                className="w-full h-12 text-base font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-5 h-5 mr-2 animate-spin" /> Entrando...
                  </>
                ) : isOpen ? (
                  "Aceitar rota"
                ) : (
                  "Entrar na rota"
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

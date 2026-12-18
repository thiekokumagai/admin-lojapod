import { useEffect, useMemo, useState } from "react";
import { Phone, Store, Tag } from "lucide-react";
import { useSettings, useUpdateSettings } from "@/hooks/useSettings";
import { useSettingsDraft } from "@/hooks/useSettingsDraft";
import { apiFetch } from "@/services/api";
import { getStoreDomainSuffix } from "@/utils/store-url";
import { formatPhone } from "@/utils/formatters";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "@/components/ui/use-toast";
import { isSuperAdmin } from "@/lib/auth";
import type { BusinessType } from "@/types/settings";
import { SettingsCard, SettingsLoading, SettingsSaveBar } from "./SettingsLayout";
import { useReportUnsaved } from "./UnsavedChanges";

const RESERVED_SUBDOMAINS = ["app", "admin", "api", "www", "localhost", "superadmin"];
const DEFAULT_STORE_NAMES = ["Minha Loja", "Loja Pod", "Podi Pedir"];
const DEFAULT_PHONES = ["(67) 99999-9999", "67999999999", "6799999-9999"];

type StoreInfoValues = {
  storeName: string;
  phone: string;
  instagram: string;
  subdomain: string;
  adminEmail: string;
  businessType: BusinessType;
};

/** Valores de exemplo antigos contam como vazio, para o lojista preencher os dele. */
function cleanVal(val: string | null | undefined, defaults: string[]) {
  if (!val) return "";
  const trimmed = val.trim();
  return defaults.some((d) => d.toLowerCase() === trimmed.toLowerCase()) ? "" : val;
}

/** Seção "Loja": nome, contato, endereço da loja na internet, e-mail de acesso e segmento. */
export function StoreInfoSettingsForm() {
  const superAdmin = isSuperAdmin();
  const { data: settings, isLoading } = useSettings({ forceEnable: true });
  const updateSettingsMutation = useUpdateSettings();
  const storeId = (settings as { storeId?: string } | undefined)?.storeId;

  const [storeData, setStoreData] = useState<{ subdomain: string; adminEmail: string } | null>(null);
  const [podConfirmCount, setPodConfirmCount] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!storeId) return;
    let cancelled = false;
    apiFetch(`/stores/${storeId}`)
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        setStoreData({ subdomain: data?.subdomain || "", adminEmail: data?.adminEmail || "" });
      })
      .catch(() => {
        if (!cancelled) setStoreData({ subdomain: "", adminEmail: "" });
      });
    return () => {
      cancelled = true;
    };
  }, [storeId]);

  const source = useMemo<StoreInfoValues | null>(() => {
    if (!settings) return null;
    if (storeId && !storeData) return null; // espera os dados da loja para não começar com campos vazios
    return {
      storeName: cleanVal(settings.storeName, DEFAULT_STORE_NAMES),
      phone: formatPhone(cleanVal(settings.phone, DEFAULT_PHONES)),
      instagram: settings.instagram || "",
      subdomain: storeData?.subdomain || "",
      adminEmail: storeData?.adminEmail || "",
      businessType: settings.businessType === "FOOD" || settings.businessType === "ACAI" ? "FOOD" : "POD",
    };
  }, [settings, storeId, storeData]);

  const { values, update, isDirty, markSaved, discard } = useSettingsDraft(source);
  useReportUnsaved("loja", isDirty);

  if (isLoading || !values) return <SettingsLoading label="Carregando dados da loja..." />;

  const handleSave = async (forceDisableCustomizations = false) => {
    if (!values.storeName.trim()) {
      toast({ variant: "destructive", title: "Erro de validação", description: "O Nome da Loja é obrigatório." });
      return;
    }
    const sub = values.subdomain.trim().toLowerCase();
    if (sub && RESERVED_SUBDOMAINS.includes(sub)) {
      toast({
        variant: "destructive",
        title: "Subdomínio reservado",
        description: `O subdomínio "${sub}" é reservado pelo sistema (app, admin, api, etc.) e não pode ser utilizado.`,
      });
      return;
    }

    setIsSaving(true);
    try {
      if (storeId) {
        await apiFetch(`/stores/${storeId}`, {
          method: "PUT",
          body: JSON.stringify({
            title: values.storeName,
            subdomain: values.subdomain,
            adminEmail: values.adminEmail,
          }),
        });
      }

      await updateSettingsMutation.mutateAsync({
        storeName: values.storeName,
        phone: values.phone,
        instagram: values.instagram,
        ...(superAdmin ? { businessType: values.businessType } : {}),
        ...(superAdmin && forceDisableCustomizations ? { forceDisableCustomizations: true } : {}),
      });

      markSaved(values);
      setPodConfirmCount(null);
      toast({ title: "Dados da loja salvos!" });
    } catch (error) {
      const err = error as { message?: string; status?: number; data?: { code?: string; customizableProductsCount?: number } };
      if (err?.status === 409 && err?.data?.code === "CUSTOMIZABLE_PRODUCTS_EXIST") {
        setPodConfirmCount(Number(err.data.customizableProductsCount) || 1);
        return;
      }
      toast({
        variant: "destructive",
        title: "Erro ao salvar",
        description: err?.message || "Ocorreu um erro ao salvar os dados da loja.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <SettingsCard
        title="Dados da loja"
        description="Nome e contatos que aparecem para o cliente."
        icon={<Store className="h-4 w-4 text-primary" />}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="store-name" className="font-medium">Nome da Loja</Label>
            <Input
              id="store-name"
              value={values.storeName}
              onChange={(e) => update({ storeName: e.target.value })}
              placeholder="Ex: Podi Pedir"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="store-phone" className="font-medium">Telefone / WhatsApp</Label>
            <div className="relative">
              <Phone className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                id="store-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                maxLength={15}
                value={values.phone}
                onChange={(e) => update({ phone: formatPhone(e.target.value) })}
                placeholder="(00) 00000-0000"
                className="pl-9"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="store-instagram" className="font-medium">Instagram</Label>
            <Input
              id="store-instagram"
              value={values.instagram}
              onChange={(e) => update({ instagram: e.target.value })}
              placeholder="Ex: @sualoja"
            />
          </div>
        </div>
      </SettingsCard>

      <SettingsCard
        title="Endereço e acesso"
        description="Endereço da loja na internet e e-mail usado para entrar no painel."
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="store-subdomain" className="font-medium">Subdomínio da Loja (URL)</Label>
            <div className="flex items-center border rounded-md overflow-hidden bg-white focus-within:ring-2 focus-within:ring-indigo-500">
              <Input
                id="store-subdomain"
                value={values.subdomain}
                onChange={(e) => update({ subdomain: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })}
                placeholder="loja1"
                className="border-0 shadow-none focus-visible:ring-0"
              />
              <span className="bg-slate-100 px-3 py-2 text-xs font-mono text-slate-500 border-l shrink-0">
                {getStoreDomainSuffix()}
              </span>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="store-admin-email" className="font-medium">E-mail do Administrador (Login)</Label>
            <Input
              id="store-admin-email"
              type="email"
              value={values.adminEmail}
              onChange={(e) => update({ adminEmail: e.target.value })}
              placeholder="admin@sualoja.com"
            />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Domínio próprio (ex.: www.sualoja.com.br) fica na seção Domínio.
        </p>
      </SettingsCard>

      <SettingsCard
        title="Segmento da loja"
        description="Define se a loja exibe recursos de montagem por etapas (Delivery / Alimentação) ou opera no modo padrão Varejo / Loja Geral."
        icon={<Tag className="h-4 w-4 text-primary" />}
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="w-full max-w-xs">
            <Select
              value={values.businessType}
              onValueChange={(value) => update({ businessType: value as BusinessType })}
              disabled={!superAdmin}
            >
              <SelectTrigger aria-label="Segmento da loja" className="w-full bg-white">
                <SelectValue placeholder="Selecione o segmento" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="POD">Varejo / Loja Geral</SelectItem>
                <SelectItem value="FOOD">Delivery / Alimentação</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {!superAdmin && (
            <span className="text-[11px] text-muted-foreground">Editável apenas pelo Super Admin</span>
          )}
        </div>
      </SettingsCard>

      <SettingsSaveBar
        isDirty={isDirty}
        isSaving={isSaving || updateSettingsMutation.isPending}
        onSave={() => void handleSave(false)}
        onDiscard={discard}
      />

      <AlertDialog
        open={podConfirmCount !== null}
        onOpenChange={(open) => {
          if (!open) setPodConfirmCount(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Produtos personalizáveis ativos</AlertDialogTitle>
            <AlertDialogDescription>
              Existem {podConfirmCount} produto(s) personalizável(is). Deseja desmarcar &apos;Personalizável&apos; em
              todos eles e trocar para Varejo / Loja Geral? Grupos e pedidos antigos não serão apagados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleSave(true)}>
              Desmarcar e trocar para Varejo / Loja Geral
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

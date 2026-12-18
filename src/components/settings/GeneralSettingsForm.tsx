import { useState, useEffect, useRef } from "react";
import { useSettings, useUpdateSettings } from "@/hooks/useSettings";
import { apiFetch } from "@/services/api";
import { uploadFavicon, uploadSettingsMedia } from "@/services/settings.service";
import { buildImageUrl } from "@/utils/image-url";
import { getStoreDomainSuffix } from "@/utils/store-url";
import { formatPhone } from "@/utils/formatters";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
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
import type {
  BusinessType,
  SearchFilterGroup,
  SearchFilterItem,
} from "@/types/settings";
import { Upload, Save, Trash2, Globe, Phone, Image as ImageIcon, Printer, Copy, Check, Key, ShieldCheck, RefreshCw, AlertCircle, Link2, ArrowUpDown } from "lucide-react";

const STORE_CNAME = import.meta.env.VITE_STORE_CNAME || "cliente-lojapod-production.up.railway.app";

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1 ml-1 px-1.5 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 transition-colors"
      onClick={() => {
        navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
      title="Copiar"
    >
      {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
    </button>
  );
}

function DnsInstructions({ domain }: { domain: string }) {
  const hasDomain = domain && domain.trim().length > 0;
  const cleanDomain = domain.replace(/^www\./, "").trim();
  const isApex = hasDomain && !cleanDomain.includes(".") ? false : hasDomain && cleanDomain.split(".").length === 2;

  return (
    <div className="p-3 bg-white border rounded-lg text-xs space-y-3 text-slate-600">
      <p className="font-semibold text-slate-800">
        📋 Como apontar seu domínio para a loja:
      </p>

      {/* Opção CNAME (www ou subdomínio) */}
      <div className="rounded-lg border border-indigo-100 bg-indigo-50/60 p-3 space-y-2">
        <p className="font-bold text-indigo-800 font-sans">
          ✅ Opção 1 — Recomendada (CNAME para <code>www</code> ou subdomínio)
        </p>
        <p className="text-slate-600 font-sans">Acesse o painel do seu provedor (Registro.br, Cloudflare, GoDaddy…) e crie o registro:</p>
        <div className="grid grid-cols-3 gap-2 mt-1">
          <div className="bg-white rounded border p-2 space-y-0.5">
            <p className="text-[10px] font-sans text-slate-500 uppercase font-bold">Tipo</p>
            <p className="font-mono font-bold text-slate-800 flex items-center">
              CNAME
              <CopyButton value="CNAME" />
            </p>
          </div>
          <div className="bg-white rounded border p-2 space-y-0.5">
            <p className="text-[10px] font-sans text-slate-500 uppercase font-bold">Nome / Host</p>
            <p className="font-mono font-bold text-slate-800 flex items-center">
              {hasDomain && domain.startsWith("www.") ? "www" : "www"}
              <CopyButton value="www" />
            </p>
          </div>
          <div className="bg-white rounded border p-2 space-y-0.5">
            <p className="text-[10px] font-sans text-slate-500 uppercase font-bold">Aponta para (Alvo)</p>
            <p className="font-mono font-bold text-indigo-700 break-all flex items-center gap-1">
              {STORE_CNAME}
              <CopyButton value={STORE_CNAME} />
            </p>
          </div>
        </div>
      </div>

      {/* Opção A (domínio raiz) */}
      <div className="rounded-lg border border-amber-100 bg-amber-50/60 p-3 space-y-2">
        <p className="font-bold text-amber-800 font-sans">
          ⚠️ Opção 2 — Domínio Raiz (<code>@</code> / sem www)
        </p>
        <p className="text-slate-600 font-sans">
          Se quiser que <strong>{hasDomain ? cleanDomain : "sualoja.com.br"}</strong> funcione sem o www,
          use um registro <strong>CNAME</strong> no nome <code>@</code> (se seu provedor suportar CNAME flatten/ALIAS)
          ou peça ao suporte do Podi Pedir o IP para criar um registro A.
        </p>
        <div className="grid grid-cols-3 gap-2 mt-1">
          <div className="bg-white rounded border p-2 space-y-0.5">
            <p className="text-[10px] font-sans text-slate-500 uppercase font-bold">Tipo</p>
            <p className="font-mono font-bold text-slate-800">CNAME</p>
          </div>
          <div className="bg-white rounded border p-2 space-y-0.5">
            <p className="text-[10px] font-sans text-slate-500 uppercase font-bold">Nome / Host</p>
            <p className="font-mono font-bold text-slate-800 flex items-center">
              @
              <CopyButton value="@" />
            </p>
          </div>
          <div className="bg-white rounded border p-2 space-y-0.5">
            <p className="text-[10px] font-sans text-slate-500 uppercase font-bold">Aponta para (Alvo)</p>
            <p className="font-mono font-bold text-indigo-700 break-all flex items-center gap-1">
              {STORE_CNAME}
              <CopyButton value={STORE_CNAME} />
            </p>
          </div>
        </div>
        <p className="text-[10px] text-amber-700 font-sans">
          ⚡ Cloudflare suporta CNAME para raiz (@). No Registro.br, use o "ALIAS" ou registre apenas o www e redirecione.
        </p>
      </div>

      <p className="text-slate-500 font-sans">
        🕐 Após salvar o domínio acima e apontar o DNS, aguarde até <strong>24 horas</strong> para propagação e clique em <strong>"Testar Apontamento DNS"</strong> para confirmar.
      </p>
    </div>
  );
}

export function GeneralSettingsForm() {
  const superAdmin = isSuperAdmin();
  const { data: settings, isLoading } = useSettings({ forceEnable: true });
  const updateSettingsMutation = useUpdateSettings();
  const [businessType, setBusinessType] = useState<BusinessType>("POD");
  const [podConfirmCount, setPodConfirmCount] = useState<number | null>(null);

  const [storeName, setStoreName] = useState("");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [whiteLogoUrl, setWhiteLogoUrl] = useState<string | null>(null);
  const [faviconUrl, setFaviconUrl] = useState<string | null>(null);
  const [topHeaderText, setTopHeaderText] = useState("");
  const [bannerUrls, setBannerUrls] = useState<string[]>([]);
  const [phone, setPhone] = useState("");
  const [instagram, setInstagram] = useState("");
  const [pixelId, setPixelId] = useState("");
  const [facebookPixelEnabled, setFacebookPixelEnabled] = useState(false);
  const [facebookConversionsToken, setFacebookConversionsToken] = useState("");
  const [facebookConversionsApiEnabled, setFacebookConversionsApiEnabled] = useState(false);
  const [adminEmail, setAdminEmail] = useState("");
  const [subdomain, setSubdomain] = useState("");
  const [customDomain, setCustomDomain] = useState("");
  const [templateId, setTemplateId] = useState<'classic' | 'menu-express' | 'urban' | 'impacto'>('classic');
  const [defaultProductSort, setDefaultProductSort] = useState<string>('newest');
  const [primaryColor, setPrimaryColor] = useState('#dc2626');
  const [secondaryColor, setSecondaryColor] = useState('#18181b');
  const [priceColor, setPriceColor] = useState('#16a34a');
  const [isVerifyingDns, setIsVerifyingDns] = useState(false);

  const [dnsResult, setDnsResult] = useState<{ isConfigured?: boolean; message?: string; recordType?: string; records?: string[] } | null>(null);

  const [exchangePolicy, setExchangePolicy] = useState("");
  const [enableExchangePolicy, setEnableExchangePolicy] = useState(false);
  const [ageVerificationEnabled, setAgeVerificationEnabled] = useState(false);

  // Estoque e Disponibilidade
  const [autoHideOutOfStock, setAutoHideOutOfStock] = useState(true);
  const [trackStockDefault, setTrackStockDefault] = useState(true);
  const [enableStockAlertNotification, setEnableStockAlertNotification] = useState(true);
  const [showVariationsOnCard, setShowVariationsOnCard] = useState(true);
  const [searchFilters, setSearchFilters] = useState<SearchFilterGroup[]>([]);
  const [uploadingFilterItem, setUploadingFilterItem] = useState<string | null>(null);

  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isUploadingWhiteLogo, setIsUploadingWhiteLogo] = useState(false);
  const [isUploadingFavicon, setIsUploadingFavicon] = useState(false);
  const [isUploadingBanner, setIsUploadingBanner] = useState(false);

  useEffect(() => {
    if (settings) {
      const cleanVal = (val: string | null | undefined, defaults: string[]) => {
        if (!val) return "";
        const trimmed = val.trim();
        return defaults.some(d => d.toLowerCase() === trimmed.toLowerCase()) ? "" : val;
      };

      setStoreName(cleanVal(settings.storeName, ["Minha Loja", "Loja Pod", "Podi Pedir"]));
      setBusinessType(settings.businessType === "FOOD" || settings.businessType === "ACAI" ? "FOOD" : "POD");
      setTemplateId((settings as any).templateId || "classic");
      setDefaultProductSort((settings as any).defaultProductSort || "newest");
      setPrimaryColor((settings as any).primaryColor || "#dc2626");
      setSecondaryColor((settings as any).secondaryColor || "#18181b");
      setPriceColor((settings as any).priceColor || "#16a34a");
      setLogoUrl(settings.logoUrl || null);
      setWhiteLogoUrl(settings.whiteLogoUrl || null);
      setFaviconUrl(settings.faviconUrl || null);
      setTopHeaderText(settings.topHeaderText || "");
      setBannerUrls(settings.bannerUrls || []);
      setPhone(formatPhone(cleanVal(settings.phone, ["(67) 99999-9999", "67999999999", "6799999-9999"])));
      setInstagram(settings.instagram || "");
      setPixelId(settings.pixelId || "");
      setFacebookPixelEnabled(!!settings.facebookPixelEnabled);
      setFacebookConversionsToken(settings.facebookConversionsToken || "");
      setFacebookConversionsApiEnabled(!!settings.facebookConversionsApiEnabled);

      const storeId = (settings as any).storeId;
      if (storeId) {
        apiFetch(`/stores/${storeId}`)
          .then((res) => res.json())
          .then((storeData) => {
            if (storeData) {
              if (storeData.adminEmail) setAdminEmail(storeData.adminEmail);
              if (storeData.subdomain) setSubdomain(storeData.subdomain);
              if (storeData.customDomain) setCustomDomain(storeData.customDomain);
            }
          })
          .catch(() => {});
      }

      setExchangePolicy(settings.exchangePolicy || "");
      setEnableExchangePolicy(!!settings.enableExchangePolicy);
      setAgeVerificationEnabled(!!settings.ageVerificationEnabled);
      setAutoHideOutOfStock(settings.autoHideOutOfStock !== undefined ? !!settings.autoHideOutOfStock : true);
      setTrackStockDefault(settings.trackStockDefault !== false);
      setEnableStockAlertNotification(settings.enableStockAlertNotification !== undefined ? !!settings.enableStockAlertNotification : true);
      setShowVariationsOnCard(settings.showVariationsOnCard !== undefined ? !!settings.showVariationsOnCard : true);
      setSearchFilters(Array.isArray(settings.searchFilters) ? settings.searchFilters : []);
    }
  }, [settings]);



  // Uploads
  const newId = () => Math.random().toString(36).slice(2, 10);

  const addFilterGroup = () =>
    setSearchFilters((prev) => [...prev, { id: newId(), name: "", items: [] }]);

  const updateFilterGroup = (groupId: string, patch: Partial<SearchFilterGroup>) =>
    setSearchFilters((prev) => prev.map((g) => (g.id === groupId ? { ...g, ...patch } : g)));

  const removeFilterGroup = (groupId: string) =>
    setSearchFilters((prev) => prev.filter((g) => g.id !== groupId));

  const addFilterItem = (groupId: string) =>
    setSearchFilters((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, items: [...g.items, { id: newId(), label: "" }] } : g))
    );

  const updateFilterItem = (groupId: string, itemId: string, patch: Partial<SearchFilterItem>) =>
    setSearchFilters((prev) =>
      prev.map((g) =>
        g.id === groupId
          ? { ...g, items: g.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)) }
          : g
      )
    );

  const removeFilterItem = (groupId: string, itemId: string) =>
    setSearchFilters((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, items: g.items.filter((i) => i.id !== itemId) } : g))
    );

  const handleFilterItemImage = async (groupId: string, itemId: string, file?: File) => {
    if (!file) return;
    setUploadingFilterItem(itemId);
    try {
      const res = await uploadSettingsMedia(file);
      updateFilterItem(groupId, itemId, { imageUrl: res.url });
    } catch {
      toast({ title: "Erro ao enviar imagem", variant: "destructive" });
    } finally {
      setUploadingFilterItem(null);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsUploadingLogo(true);
      const res = await uploadSettingsMedia(file);
      setLogoUrl(res.url);
      toast({ title: "Logo atualizada com sucesso!" });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Erro no upload",
        description: "Falha ao enviar a imagem do logo.",
      });
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const handleWhiteLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsUploadingWhiteLogo(true);
      const res = await uploadSettingsMedia(file);
      setWhiteLogoUrl(res.url);
      toast({ title: "Logo branca atualizada com sucesso!" });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Erro no upload",
        description: "Falha ao enviar a imagem da logo branca.",
      });
    } finally {
      setIsUploadingWhiteLogo(false);
    }
  };

  const handleFaviconUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsUploadingFavicon(true);
      const res = await uploadFavicon(file);
      setFaviconUrl(res.url);
      toast({ title: "Favicon atualizado com sucesso!" });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Erro no upload",
        description: "Falha ao enviar a imagem do favicon.",
      });
    } finally {
      setIsUploadingFavicon(false);
    }
  };

const cropImageTo1800x745 = (file: File): Promise<File> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(url);
      const targetWidth = 1800;
      const targetHeight = 745;

      const canvas = document.createElement("canvas");
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext("2d");

      if (!ctx) {
        reject(new Error("Não foi possível criar o contexto gráfico."));
        return;
      }

      const targetAspect = targetWidth / targetHeight;
      const imageAspect = img.width / img.height;

      let renderWidth = targetWidth;
      let renderHeight = targetHeight;
      let offsetX = 0;
      let offsetY = 0;

      if (imageAspect > targetAspect) {
        renderHeight = targetHeight;
        renderWidth = img.width * (targetHeight / img.height);
        offsetX = (targetWidth - renderWidth) / 2;
      } else {
        renderWidth = targetWidth;
        renderHeight = img.height * (targetWidth / img.width);
        offsetY = (targetHeight - renderHeight) / 2;
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, offsetX, offsetY, renderWidth, renderHeight);

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error("Falha ao converter o canvas para Blob."));
            return;
          }
          const croppedFile = new File(
            [blob],
            `banner_1800x745_${Date.now()}.png`,
            { type: "image/png" }
          );
          resolve(croppedFile);
        },
        "image/png",
        0.95
      );
    };

    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };

    img.src = url;
  });
};

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (bannerUrls.length >= 7) {
      toast({
        variant: "destructive",
        title: "Limite de banners atingido",
        description: "Você só pode adicionar até 7 banners promocionais.",
      });
      return;
    }

    try {
      setIsUploadingBanner(true);
      const croppedFile = await cropImageTo1800x745(file);
      const res = await uploadSettingsMedia(croppedFile);
      setBannerUrls((prev) => [...prev, res.url]);
      toast({ title: "Banner recortado (1800x745) e adicionado com sucesso!" });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Erro no upload",
        description: "Falha ao processar e enviar o banner promocional.",
      });
    } finally {
      setIsUploadingBanner(false);
      e.target.value = "";
    }
  };

  const handleRemoveBanner = (index: number) => {
    setBannerUrls((prev) => prev.filter((_, i) => i !== index));
    toast({ title: "Banner removido." });
  };

  const handleVerifyDns = async () => {
    const storeId = (settings as any)?.storeId;
    if (!storeId) return;

    try {
      setIsVerifyingDns(true);
      const res = await apiFetch(`/stores/${storeId}/verify-dns`, { method: "POST" });
      const data = await res.json();
      setDnsResult(data);
      if (data.isConfigured) {
        toast({
          title: "DNS Verificado!",
          description: data.message || "Seu domínio próprio está apontado corretamente.",
        });
      } else {
        toast({
          variant: "destructive",
          title: "DNS Pendente",
          description: data.message || "Apontamento DNS ainda não localizado.",
        });
      }
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Erro na verificação",
        description: err.message || "Não foi possível testar o DNS.",
      });
    } finally {
      setIsVerifyingDns(false);
    }
  };

  const handleSave = async (forceDisableCustomizations = false) => {
    if (!storeName.trim()) {
      toast({
        variant: "destructive",
        title: "Erro de validação",
        description: "O Nome da Loja é obrigatório.",
      });
      return;
    }

    const RESERVED_SUBDOMAINS = ['app', 'admin', 'api', 'www', 'localhost', 'superadmin'];
    const sub = subdomain.trim().toLowerCase();
    if (sub && RESERVED_SUBDOMAINS.includes(sub)) {
      toast({
        variant: "destructive",
        title: "Subdomínio reservado",
        description: `O subdomínio "${sub}" é reservado pelo sistema (app, admin, api, etc.) e não pode ser utilizado.`,
      });
      return;
    }

    try {
      const storeId = (settings as any)?.storeId;
      if (storeId) {
        await apiFetch(`/stores/${storeId}`, {
          method: 'PUT',
          body: JSON.stringify({
            title: storeName,
            subdomain,
            customDomain: customDomain.trim() ? customDomain.trim() : null,
            adminEmail,
          }),
        });
      }

      await updateSettingsMutation.mutateAsync({
        storeName,
        ...(superAdmin ? { businessType } : {}),
        ...(superAdmin && forceDisableCustomizations
          ? { forceDisableCustomizations: true }
          : {}),
        templateId,
        defaultProductSort,
        primaryColor,
        secondaryColor,
        priceColor,
        logoUrl,
        whiteLogoUrl,
        faviconUrl,
        topHeaderText,
        bannerUrls,
        phone,
        instagram,
        pixelId,
        facebookPixelEnabled,
        facebookConversionsToken: facebookConversionsToken || null,
        facebookConversionsApiEnabled,
        exchangePolicy,
        enableExchangePolicy,
        ageVerificationEnabled,
        autoHideOutOfStock,
        trackStockDefault,
        enableStockAlertNotification,
        showVariationsOnCard,
        searchFilters: searchFilters
          .map((g) => ({
            ...g,
            name: g.name.trim(),
            items: g.items
              .map((i) => ({ ...i, label: i.label.trim() }))
              .filter((i) => i.label),
          }))
          .filter((g) => g.name && g.items.length > 0),
      });

      setPodConfirmCount(null);
      toast({
        title: "Configurações atualizadas!",
        description: "As informações da loja, e-mail do admin e subdomínio foram salvos com sucesso.",
      });
    } catch (err: any) {
      if (
        err?.status === 409 &&
        err?.data?.code === "CUSTOMIZABLE_PRODUCTS_EXIST"
      ) {
        setPodConfirmCount(Number(err.data.customizableProductsCount) || 1);
        return;
      }
      toast({
        variant: "destructive",
        title: "Erro ao salvar",
        description: err.message || "Ocorreu um erro ao atualizar as configurações gerais.",
      });
    }
  };

  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-5 text-center text-muted-foreground">
          Carregando configurações gerais...
        </CardContent>
      </Card>
    );
  }

  return (
    <>
    <Card>
      <CardContent className="p-5 space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-base">Identidade Visual da Loja</h2>
          <Button size="sm" onClick={() => void handleSave(false)} disabled={updateSettingsMutation.isPending}>
            <Save className="h-4 w-4 mr-1" />
            {updateSettingsMutation.isPending ? "Salvando..." : "Salvar"}
          </Button>
        </div>

        {/* Segmento da loja (somente Super Admin edita) */}
        <div className="p-4 bg-slate-50 border rounded-xl space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
              Segmento da loja
            </h3>
            {!superAdmin && (
              <span className="text-[11px] text-muted-foreground">
                Editável apenas pelo Super Admin
              </span>
            )}
          </div>
          <div className="max-w-xs">
            <Select
              value={businessType}
              onValueChange={(value) => setBusinessType(value as BusinessType)}
              disabled={!superAdmin}
            >
              <SelectTrigger
                aria-label="Segmento da loja"
                className="w-full bg-white"
              >
                <SelectValue placeholder="Selecione o segmento" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="POD">Varejo / Loja Geral</SelectItem>
                <SelectItem value="FOOD">Delivery / Alimentação</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <p className="text-xs text-muted-foreground">
            Define se a loja exibe recursos de montagem por etapas (Delivery / Alimentação) ou opera no modo padrão Varejo / Loja Geral.
          </p>
        </div>

        {/* Seleção de Template de Layout */}
        <div className="space-y-4">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Template &amp; Paleta de Cores</h3>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div
              onClick={() => setTemplateId("classic")}
              className={`p-4 rounded-xl border-2 cursor-pointer transition-all ${
                templateId === "classic"
                  ? "border-primary bg-primary/5 shadow-sm"
                  : "border-border hover:border-muted-foreground/50 bg-white"
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-bold text-sm">Template Classic</span>
                {templateId === "classic" && (
                  <span className="text-xs bg-primary text-primary-foreground px-2 py-0.5 rounded-full font-semibold">Ativo</span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Layout e-commerce padrão com barra de busca topo, navegação em grade e hero de destaque.
              </p>
            </div>

            <div
              onClick={() => setTemplateId("menu-express")}
              className={`p-4 rounded-xl border-2 cursor-pointer transition-all ${
                templateId === "menu-express"
                  ? "border-primary bg-primary/5 shadow-sm"
                  : "border-border hover:border-muted-foreground/50 bg-white"
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-bold text-sm">Template Menu Express</span>
                {templateId === "menu-express" && (
                  <span className="text-xs bg-primary text-primary-foreground px-2 py-0.5 rounded-full font-semibold">Ativo</span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Layout estilo cardápio digital/vitrine rápida com abas horizontais fixas e resumo flutuante.
              </p>
            </div>

            <div
              onClick={() => setTemplateId("urban")}
              className={`p-4 rounded-xl border-2 cursor-pointer transition-all ${
                templateId === "urban"
                  ? "border-primary bg-primary/5 shadow-sm"
                  : "border-border hover:border-muted-foreground/50 bg-white"
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-bold text-sm">Template Urban (Sidebar)</span>
                {templateId === "urban" && (
                  <span className="text-xs bg-primary text-primary-foreground px-2 py-0.5 rounded-full font-semibold">Ativo</span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Layout escuro moderno com navegação lateral (desktop), drawer de categorias e cards horizontais com ação rápida.
              </p>
            </div>

            <div
              onClick={() => setTemplateId("impacto")}
              className={`p-4 rounded-xl border-2 cursor-pointer transition-all ${
                templateId === "impacto"
                  ? "border-primary bg-primary/5 shadow-sm"
                  : "border-border hover:border-muted-foreground/50 bg-white"
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-bold text-sm">Template Impacto</span>
                {templateId === "impacto" && (
                  <span className="text-xs bg-primary text-primary-foreground px-2 py-0.5 rounded-full font-semibold">Ativo</span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Visual forte: títulos grandes em faixas na cor da loja, cantos retos e preços em destaque, inclusive na sacola e no checkout.
              </p>
            </div>
          </div>

          {/* Ordenação Padrão do Catálogo */}
          <div className="p-4 bg-slate-50 border rounded-xl space-y-3">
            <div className="flex items-center gap-2">
              <ArrowUpDown className="h-4 w-4 text-primary" />
              <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wide">Ordenação Padrão dos Produtos</h4>
            </div>
            <p className="text-xs text-muted-foreground">
              Define a ordem inicial que os produtos aparecem para o cliente na vitrine (produtos em destaque e promoção continuam fixos no topo). O cliente ainda poderá alternar a ordenação livremente na loja.
            </p>
            <div className="max-w-xs">
              <Select value={defaultProductSort} onValueChange={setDefaultProductSort}>
                <SelectTrigger className="w-full bg-white">
                  <SelectValue placeholder="Selecione a ordenação padrão" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">Novidades (Mais recentes)</SelectItem>
                  <SelectItem value="category">Por Categoria</SelectItem>
                  <SelectItem value="a-z">Alfabética (A-Z)</SelectItem>
                  <SelectItem value="z-a">Alfabética (Z-A)</SelectItem>
                  <SelectItem value="lowest-price">Menor Preço</SelectItem>
                  <SelectItem value="highest-price">Maior Preço</SelectItem>
                  <SelectItem value="default">Mais Vendidos</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Color Pickers */}
          <div className="p-4 bg-slate-50 border rounded-xl space-y-4">
            <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wide">Cores Personalizadas da Loja</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <Label className="font-medium text-xs">Cor Primária (Botões &amp; Destaques)</Label>
                <div className="flex items-center gap-3 mt-1.5">
                  <input
                    type="color"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="h-9 w-12 rounded border cursor-pointer p-0.5 bg-white"
                  />
                  <Input
                    type="text"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="font-mono text-xs uppercase"
                    placeholder="#DC2626"
                  />
                </div>
              </div>

              <div>
                <Label className="font-medium text-xs">Cor dos Preços (Catálogo &amp; Cards)</Label>
                <div className="flex items-center gap-3 mt-1.5">
                  <input
                    type="color"
                    value={priceColor}
                    onChange={(e) => setPriceColor(e.target.value)}
                    className="h-9 w-12 rounded border cursor-pointer p-0.5 bg-white"
                  />
                  <Input
                    type="text"
                    value={priceColor}
                    onChange={(e) => setPriceColor(e.target.value)}
                    className="font-mono text-xs uppercase"
                    placeholder="#16A34A"
                  />
                </div>
              </div>

              <div>
                <Label className="font-medium text-xs">Cor Secundária (Textos &amp; Contrastes)</Label>
                <div className="flex items-center gap-3 mt-1.5">
                  <input
                    type="color"
                    value={secondaryColor}
                    onChange={(e) => setSecondaryColor(e.target.value)}
                    className="h-9 w-12 rounded border cursor-pointer p-0.5 bg-white"
                  />
                  <Input
                    type="text"
                    value={secondaryColor}
                    onChange={(e) => setSecondaryColor(e.target.value)}
                    className="font-mono text-xs uppercase"
                    placeholder="#18181B"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Identidade Visual */}
        <div className="space-y-4">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Identidade Visual</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div className="space-y-2">
              <Label className="font-medium">Logo da Loja</Label>
              <div className="flex items-center gap-4">
                <div className="h-20 w-20 rounded-lg bg-muted flex items-center justify-center border overflow-hidden">
                  {logoUrl ? (
                    <img src={buildImageUrl(logoUrl)} alt="Logo" className="h-full w-full object-cover" />
                  ) : (
                    <ImageIcon className="h-8 w-8 text-muted-foreground" />
                  )}
                </div>
                <label className="flex items-center gap-2 cursor-pointer text-sm text-primary hover:underline font-medium">
                  <Upload className="h-4 w-4" /> {isUploadingLogo ? "Enviando..." : "Enviar nova logo"}
                  <input type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} disabled={isUploadingLogo} />
                </label>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="font-medium">Logo Branca (Painel Admin & Links)</Label>
              <div className="flex items-center gap-4">
                <div className="h-20 w-20 rounded-lg bg-muted flex items-center justify-center border overflow-hidden">
                  {whiteLogoUrl ? (
                    <img src={buildImageUrl(whiteLogoUrl)} alt="Logo Branca" className="h-full w-full object-cover" />
                  ) : (
                    <ImageIcon className="h-8 w-8 text-white/50" />
                  )}
                </div>
                <label className="flex items-center gap-2 cursor-pointer text-sm text-primary hover:underline font-medium">
                  <Upload className="h-4 w-4" /> {isUploadingWhiteLogo ? "Enviando..." : "Enviar logo branca"}
                  <input type="file" accept="image/*" className="hidden" onChange={handleWhiteLogoUpload} disabled={isUploadingWhiteLogo} />
                </label>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="font-medium">Favicon (Ícone do Navegador)</Label>
              <div className="flex items-center gap-4">
                <div className="h-10 w-10 rounded bg-muted flex items-center justify-center border overflow-hidden">
                  {faviconUrl ? (
                    <img src={buildImageUrl(faviconUrl)} alt="Favicon" className="h-full w-full object-cover" />
                  ) : (
                    <Globe className="h-5 w-5 text-muted-foreground" />
                  )}
                </div>
                <label className="flex items-center gap-2 cursor-pointer text-sm text-primary hover:underline font-medium">
                  <Upload className="h-4 w-4" /> {isUploadingFavicon ? "Enviando..." : "Enviar favicon"}
                  <input type="file" accept="image/*" className="hidden" onChange={handleFaviconUpload} disabled={isUploadingFavicon} />
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Top Header Text e Banners */}
        <div className="space-y-4">


          <div className="space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <div>
                <Label className="font-medium">Banners Promocionais (Até 7 Imagens)</Label>
                <p className="text-xs text-muted-foreground">
                  Recorte automático ativado: todas as imagens são convertidas para <strong>1800 x 745 px</strong> ao enviar.
                </p>
              </div>
              <span className="text-xs font-semibold text-muted-foreground">{bannerUrls.length}/7 banners</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {bannerUrls.map((url, idx) => (
                <div key={idx} className="relative aspect-[1800/745] rounded-lg overflow-hidden border bg-muted group shadow-sm">
                  <img src={buildImageUrl(url)} alt={`Banner ${idx + 1}`} className="h-full w-full object-cover" />
                  <Button
                    size="icon"
                    variant="destructive"
                    className="absolute top-2 right-2 h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity"
                    onClick={() => handleRemoveBanner(idx)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}

              {bannerUrls.length < 7 && (
                <label className="flex flex-col items-center justify-center aspect-[1800/745] rounded-lg border border-dashed hover:bg-muted cursor-pointer transition-colors p-4">
                  <Upload className="h-6 w-6 text-muted-foreground mb-1" />
                  <span className="text-xs font-medium text-muted-foreground">
                    {isUploadingBanner ? "Recortando & Enviando..." : "Enviar Banner (1800x745)"}
                  </span>
                  <input type="file" accept="image/*" className="hidden" onChange={handleBannerUpload} disabled={isUploadingBanner} />
                </label>
              )}
            </div>
          </div>
        </div>

        {/* Contato & Redes Sociais */}
        <div className="space-y-4">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Contato &amp; Redes Sociais</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="font-medium">Subdomínio da Loja (URL)</Label>
              <div className="flex items-center border rounded-md overflow-hidden bg-white focus-within:ring-2 focus-within:ring-indigo-500">
                <Input
                  value={subdomain}
                  onChange={(e) => setSubdomain(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                  placeholder="loja1"
                  className="border-0 shadow-none focus-visible:ring-0"
                />
                <span className="bg-slate-100 px-3 py-2 text-xs font-mono text-slate-500 border-l shrink-0">{getStoreDomainSuffix()}</span>
              </div>
            </div>
            <div>
              <Label className="font-medium">E-mail do Administrador (Login)</Label>
              <Input
                type="email"
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                placeholder="admin@sualoja.com"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="font-medium">Nome da Loja</Label>
              <Input
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="Ex: Podi Pedir"
              />
            </div>
            <div>
              <Label className="font-medium">Telefone / WhatsApp</Label>
              <div className="relative">
                <Phone className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  maxLength={15}
                  value={phone}
                  onChange={(e) => setPhone(formatPhone(e.target.value))}
                  placeholder="(00) 00000-0000"
                  className="pl-9"
                />
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="font-medium">Instagram</Label>
              <Input
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                placeholder="Ex: @sualoja"
              />
            </div>
          </div>

          {/* Meta (Facebook) */}
          <div className="p-4 bg-slate-50 border rounded-xl space-y-4">
            <h3 className="text-sm font-semibold text-slate-700">Meta (Facebook)</h3>
            <p className="text-xs text-muted-foreground -mt-2">Otimize os resultados dos seus anúncios, enviando eventos da navegação dos usuários em sua loja.</p>

            {/* Pixel toggle + ID sempre visível */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Switch
                  id="facebook-pixel-enabled"
                  checked={facebookPixelEnabled}
                  onCheckedChange={setFacebookPixelEnabled}
                />
                <Label htmlFor="facebook-pixel-enabled" className="font-medium cursor-pointer">Pixel</Label>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Identificação do Pixel</Label>
                <Input
                  value={pixelId}
                  onChange={(e) => setPixelId(e.target.value)}
                  placeholder="Ex: 968087525680420"
                  className="mt-1"
                  disabled={!facebookPixelEnabled}
                />
              </div>
            </div>

            {/* Conversions API toggle + Token sempre visível */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Switch
                  id="facebook-capi-enabled"
                  checked={facebookConversionsApiEnabled}
                  onCheckedChange={setFacebookConversionsApiEnabled}
                />
                <Label htmlFor="facebook-capi-enabled" className="font-medium cursor-pointer">API de Conversões</Label>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground flex items-center gap-1">
                  Token da API de Conversões
                  <span title="Token do Meta para envio de eventos server-side via Conversions API" className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-muted text-muted-foreground text-[10px] font-bold cursor-help">?</span>
                </Label>
                <Input
                  value={facebookConversionsToken}
                  onChange={(e) => setFacebookConversionsToken(e.target.value)}
                  placeholder="Ex: EAATEOiZAha9oBSe..."
                  type="text"
                  autoComplete="off"
                  className="mt-1"
                  disabled={!facebookConversionsApiEnabled}
                />
              </div>
            </div>
          </div>
        </div>


        {/* Estoque e Disponibilidade */}
        <div className="space-y-4 pt-4 border-t">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
            Estoque e Disponibilidade
          </h3>
          <div className="space-y-3 rounded-lg border p-4 bg-muted/20">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-0.5">
                <Label
                  className="font-medium text-sm cursor-pointer select-none"
                  onClick={() => setTrackStockDefault(!trackStockDefault)}
                >
                  Controlar estoque dos produtos
                </Label>
                <p className="text-xs text-muted-foreground">
                  Padrão da loja. Ligado: a venda baixa o estoque e trava quando acaba. Desligado: os produtos vendem sem limite e sem baixar estoque, e você desativa o produto quando acabar (bom para padaria e produção do dia). Cada produto pode seguir este padrão ou ter a própria regra.
                </p>
              </div>
              <Switch
                checked={trackStockDefault}
                onCheckedChange={setTrackStockDefault}
              />
            </div>

            <div className="flex items-start justify-between gap-4 pt-3 border-t">
              <div className="space-y-0.5">
                <Label
                  className="font-medium text-sm cursor-pointer select-none"
                  onClick={() => setAutoHideOutOfStock(!autoHideOutOfStock)}
                >
                  Ocultar produtos esgotados automaticamente
                </Label>
                <p className="text-xs text-muted-foreground">
                  Quando o estoque zerar após uma venda, desativa a visibilidade do produto na loja. Se desativado, o produto continua visível com o selo de esgotado. Não vale para produtos sem controle de estoque.
                </p>
              </div>
              <Switch
                checked={autoHideOutOfStock}
                onCheckedChange={setAutoHideOutOfStock}
              />
            </div>

            <div className="flex items-start justify-between gap-4 pt-3 border-t">
              <div className="space-y-0.5">
                <Label
                  className="font-medium text-sm cursor-pointer select-none"
                  onClick={() => setEnableStockAlertNotification(!enableStockAlertNotification)}
                >
                  Habilitar botão &quot;Avise-me quando chegar&quot;
                </Label>
                <p className="text-xs text-muted-foreground">
                  Permite que os clientes deixem o WhatsApp para serem avisados quando produtos ou variações esgotadas voltarem ao estoque.
                </p>
              </div>
              <Switch
                checked={enableStockAlertNotification}
                onCheckedChange={setEnableStockAlertNotification}
              />
            </div>

            <div className="flex items-start justify-between gap-4 pt-3 border-t">
              <div className="space-y-0.5">
                <Label
                  className="font-medium text-sm cursor-pointer select-none"
                  onClick={() => setShowVariationsOnCard(!showVariationsOnCard)}
                >
                  Exibir variações na listagem de produtos
                </Label>
                <p className="text-xs text-muted-foreground">
                  Quando ativado, os sabores e opções de variação são exibidos nos cards da vitrine em todos os temas. Se desativado, o cliente escolhe a variação somente após clicar para adicionar/comprar.
                </p>
              </div>
              <Switch
                checked={showVariationsOnCard}
                onCheckedChange={setShowVariationsOnCard}
              />
            </div>

            <div className="space-y-3 pt-3 border-t">
              <div className="space-y-0.5">
                <Label className="font-medium text-sm">Filtros da loja (marca, sabor, produto...)</Label>
                <p className="text-xs text-muted-foreground">
                  Crie grupos (ex.: Sabor, Marca) e adicione itens com imagem. Na loja aparece um ícone de filtro ao lado do menu; ao clicar num item, a loja busca por aquela palavra.
                </p>
              </div>

              {searchFilters.map((group) => (
                <div key={group.id} className="rounded-lg border p-3 space-y-3">
                  <div className="flex gap-2">
                    <Input
                      value={group.name}
                      placeholder="Nome do grupo (ex.: Sabor)"
                      onChange={(e) => updateFilterGroup(group.id, { name: e.target.value })}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Remover grupo"
                      onClick={() => removeFilterGroup(group.id)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>

                  <div className="space-y-2">
                    {group.items.map((item) => (
                      <div key={item.id} className="flex items-center gap-2">
                        <label
                          className="relative flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border bg-muted"
                          title="Enviar imagem"
                        >
                          {item.imageUrl ? (
                            <img src={buildImageUrl(item.imageUrl)} alt="" className="h-full w-full object-cover" />
                          ) : uploadingFilterItem === item.id ? (
                            <RefreshCw className="h-4 w-4 animate-spin text-muted-foreground" />
                          ) : (
                            <ImageIcon className="h-4 w-4 text-muted-foreground" />
                          )}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              handleFilterItemImage(group.id, item.id, e.target.files?.[0]);
                              e.target.value = "";
                            }}
                          />
                        </label>
                        <Input
                          value={item.label}
                          placeholder="Palavra da busca (ex.: Menta)"
                          onChange={(e) => updateFilterItem(group.id, item.id, { label: e.target.value })}
                        />
                        {item.imageUrl && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => updateFilterItem(group.id, item.id, { imageUrl: undefined })}
                          >
                            Sem imagem
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Remover item"
                          onClick={() => removeFilterItem(group.id, item.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                    <Button type="button" variant="outline" size="sm" onClick={() => addFilterItem(group.id)}>
                      + Adicionar item
                    </Button>
                  </div>
                </div>
              ))}

              <Button type="button" variant="outline" onClick={addFilterGroup}>
                + Adicionar grupo de filtro
              </Button>
            </div>
          </div>
        </div>

        {/* Loja com produtos para maiores de 18 anos */}

        <div className="space-y-1 pt-4 border-t">

          <div className="flex items-center gap-2">

            <Switch

              id="age-verification-enabled"

              checked={ageVerificationEnabled}

              onCheckedChange={setAgeVerificationEnabled}

            />

            <Label htmlFor="age-verification-enabled" className="font-normal text-sm cursor-pointer select-none">

              Loja com produtos para maiores de 18 anos

            </Label>

          </div>

          <p className="text-xs text-muted-foreground">

            Ligado: a loja pergunta "Você tem 18 anos ou mais?" toda vez que o cliente entra.

          </p>

        </div>


        {/* Política de Trocas */}
        <div className="space-y-4 pt-4 border-t">
          <div className="flex items-center gap-2">
            <Switch checked={enableExchangePolicy} onCheckedChange={setEnableExchangePolicy} />
            <Label className="font-normal text-sm cursor-pointer select-none" onClick={() => setEnableExchangePolicy(!enableExchangePolicy)}>
              Ativar página de Política de Trocas na loja
            </Label>
          </div>

          {enableExchangePolicy && (
            <div className="space-y-2 animate-in fade-in slide-in-from-top-2 duration-300">
              <Label className="font-medium">Texto da Política</Label>
              <Textarea 
                placeholder="Descreva aqui as regras de trocas, prazos e condições para devolução de produtos..."
                value={exchangePolicy}
                onChange={(e) => setExchangePolicy(e.target.value)}
                className="min-h-[120px]"
              />
              <p className="text-xs text-muted-foreground">
                Este texto será exibido na página de Política de Trocas da sua loja.
              </p>
            </div>
          )}
        </div>

          <div className="flex justify-end pt-4 border-t">
            <Button size="sm" onClick={() => void handleSave(false)} disabled={updateSettingsMutation.isPending}>
              <Save className="h-4 w-4 mr-1" />
              {updateSettingsMutation.isPending ? "Salvando..." : "Salvar Configurações"}
            </Button>
          </div>
        </CardContent>
      </Card>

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
              Existem {podConfirmCount} produto(s) personalizável(is). Deseja
              desmarcar &apos;Personalizável&apos; em todos eles e trocar para
              Varejo / Loja Geral? Grupos e pedidos antigos não serão apagados.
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
    </>
  );
}

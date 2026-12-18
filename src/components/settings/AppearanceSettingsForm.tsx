import { useMemo, useState } from "react";
import { Globe, Image as ImageIcon, LayoutTemplate, Palette, Trash2, Upload } from "lucide-react";
import { useSettings, useUpdateSettings } from "@/hooks/useSettings";
import { useSettingsDraft } from "@/hooks/useSettingsDraft";
import { uploadFavicon, uploadSettingsMedia } from "@/services/settings.service";
import { buildImageUrl } from "@/utils/image-url";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/use-toast";
import type { StoreSettings } from "@/types/settings";
import { SettingsCard, SettingsLoading, SettingsSaveBar } from "./SettingsLayout";
import { useReportUnsaved } from "./UnsavedChanges";

type TemplateId = NonNullable<StoreSettings["templateId"]>;

type AppearanceValues = {
  templateId: TemplateId;
  primaryColor: string;
  secondaryColor: string;
  priceColor: string;
  logoUrl: string | null;
  whiteLogoUrl: string | null;
  faviconUrl: string | null;
  bannerUrls: string[];
};

const MAX_BANNERS = 7;

const TEMPLATES: { id: TemplateId; name: string; description: string }[] = [
  {
    id: "classic",
    name: "Template Classic",
    description: "Layout e-commerce padrão com barra de busca topo, navegação em grade e hero de destaque.",
  },
  {
    id: "menu-express",
    name: "Template Menu Express",
    description: "Layout estilo cardápio digital/vitrine rápida com abas horizontais fixas e resumo flutuante.",
  },
  {
    id: "urban",
    name: "Template Urban (Sidebar)",
    description:
      "Layout escuro moderno com navegação lateral (desktop), drawer de categorias e cards horizontais com ação rápida.",
  },
  {
    id: "impacto",
    name: "Template Impacto",
    description:
      "Visual forte: títulos grandes em faixas na cor da loja, cantos retos e preços em destaque, inclusive na sacola e no checkout.",
  },
];

const COLORS: { key: "primaryColor" | "priceColor" | "secondaryColor"; label: string; placeholder: string }[] = [
  { key: "primaryColor", label: "Cor Primária (Botões & Destaques)", placeholder: "#DC2626" },
  { key: "priceColor", label: "Cor dos Preços (Catálogo & Cards)", placeholder: "#16A34A" },
  { key: "secondaryColor", label: "Cor Secundária (Textos & Contrastes)", placeholder: "#18181B" },
];

/** Recorta e redimensiona a imagem para 1800x745 (proporção dos banners da loja). */
function cropImageTo1800x745(file: File): Promise<File> {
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
          resolve(new File([blob], `banner_1800x745_${Date.now()}.png`, { type: "image/png" }));
        },
        "image/png",
        0.95,
      );
    };

    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };

    img.src = url;
  });
}

/** Seção "Aparência": tema visual, cores, logos e banners. */
export function AppearanceSettingsForm() {
  const { data: settings, isLoading } = useSettings({ forceEnable: true });
  const updateSettingsMutation = useUpdateSettings();
  const [uploading, setUploading] = useState<null | "logo" | "whiteLogo" | "favicon" | "banner">(null);

  const source = useMemo<AppearanceValues | null>(() => {
    if (!settings) return null;
    return {
      templateId: settings.templateId || "classic",
      primaryColor: settings.primaryColor || "#dc2626",
      secondaryColor: settings.secondaryColor || "#18181b",
      priceColor: settings.priceColor || "#16a34a",
      logoUrl: settings.logoUrl || null,
      whiteLogoUrl: settings.whiteLogoUrl || null,
      faviconUrl: settings.faviconUrl || null,
      bannerUrls: settings.bannerUrls || [],
    };
  }, [settings]);

  const { values, update, isDirty, markSaved, discard } = useSettingsDraft(source);
  useReportUnsaved("aparencia", isDirty);

  if (isLoading || !values) return <SettingsLoading label="Carregando aparência..." />;

  const uploadImage = async (
    kind: "logo" | "whiteLogo" | "favicon",
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const labels = { logo: "do logo", whiteLogo: "da logo branca", favicon: "do favicon" } as const;
    try {
      setUploading(kind);
      const res = kind === "favicon" ? await uploadFavicon(file) : await uploadSettingsMedia(file);
      if (kind === "logo") update({ logoUrl: res.url });
      if (kind === "whiteLogo") update({ whiteLogoUrl: res.url });
      if (kind === "favicon") update({ faviconUrl: res.url });
      toast({ title: "Imagem enviada", description: "Clique em Salvar para aplicar na loja." });
    } catch {
      toast({ variant: "destructive", title: "Erro no upload", description: `Falha ao enviar a imagem ${labels[kind]}.` });
    } finally {
      setUploading(null);
    }
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (values.bannerUrls.length >= MAX_BANNERS) {
      toast({
        variant: "destructive",
        title: "Limite de banners atingido",
        description: "Você só pode adicionar até 7 banners promocionais.",
      });
      return;
    }
    try {
      setUploading("banner");
      const croppedFile = await cropImageTo1800x745(file);
      const res = await uploadSettingsMedia(croppedFile);
      update((prev) => ({ bannerUrls: [...prev.bannerUrls, res.url] }));
      toast({ title: "Banner recortado (1800x745) e adicionado", description: "Clique em Salvar para aplicar na loja." });
    } catch {
      toast({
        variant: "destructive",
        title: "Erro no upload",
        description: "Falha ao processar e enviar o banner promocional.",
      });
    } finally {
      setUploading(null);
    }
  };

  const handleSave = async () => {
    try {
      await updateSettingsMutation.mutateAsync({ ...values });
      markSaved(values);
      toast({ title: "Aparência salva!" });
    } catch (error) {
      const err = error as { message?: string; status?: number; data?: { code?: string; customizableProductsCount?: number } };
      toast({
        variant: "destructive",
        title: "Erro ao salvar",
        description: err?.message || "Ocorreu um erro ao salvar a aparência.",
      });
    }
  };

  const imageSlots = [
    { kind: "logo" as const, label: "Logo da Loja", url: values.logoUrl, alt: "Logo", button: "Enviar nova logo", size: "h-20 w-20" },
    {
      kind: "whiteLogo" as const,
      label: "Logo Branca (Painel Admin & Links)",
      url: values.whiteLogoUrl,
      alt: "Logo Branca",
      button: "Enviar logo branca",
      size: "h-20 w-20",
    },
    {
      kind: "favicon" as const,
      label: "Favicon (Ícone do Navegador)",
      url: values.faviconUrl,
      alt: "Favicon",
      button: "Enviar favicon",
      size: "h-10 w-10",
    },
  ];

  return (
    <div className="space-y-4">
      <SettingsCard
        title="Tema da loja"
        description="Escolha o layout da vitrine."
        icon={<LayoutTemplate className="h-4 w-4 text-primary" />}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {TEMPLATES.map((template) => {
            const active = values.templateId === template.id;
            return (
              <button
                key={template.id}
                type="button"
                aria-pressed={active}
                onClick={() => update({ templateId: template.id })}
                className={`text-left p-4 rounded-xl border-2 transition-all ${
                  active ? "border-primary bg-primary/5 shadow-sm" : "border-border hover:border-muted-foreground/50 bg-white"
                }`}
              >
                <div className="flex items-center justify-between mb-2 gap-2">
                  <span className="font-bold text-sm text-foreground">{template.name}</span>
                  {active && (
                    <span className="text-xs bg-primary text-primary-foreground px-2 py-0.5 rounded-full font-semibold">
                      Ativo
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">{template.description}</p>
              </button>
            );
          })}
        </div>
      </SettingsCard>

      <SettingsCard
        title="Cores"
        description="Cores dos botões, preços e textos da loja."
        icon={<Palette className="h-4 w-4 text-primary" />}
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {COLORS.map((color) => (
            <div key={color.key}>
              <Label className="font-medium text-xs">{color.label}</Label>
              <div className="flex items-center gap-3 mt-1.5">
                <input
                  type="color"
                  aria-label={color.label}
                  value={values[color.key]}
                  onChange={(e) => update({ [color.key]: e.target.value } as Partial<AppearanceValues>)}
                  className="h-9 w-12 rounded border cursor-pointer p-0.5 bg-white"
                />
                <Input
                  type="text"
                  value={values[color.key]}
                  onChange={(e) => update({ [color.key]: e.target.value } as Partial<AppearanceValues>)}
                  className="font-mono text-xs uppercase"
                  placeholder={color.placeholder}
                />
              </div>
            </div>
          ))}
        </div>
      </SettingsCard>

      <SettingsCard
        title="Logos e ícone"
        description="Imagens da marca na loja, no painel e na aba do navegador."
        icon={<ImageIcon className="h-4 w-4 text-primary" />}
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          {imageSlots.map((slot) => (
            <div key={slot.kind} className="space-y-2">
              <Label className="font-medium">{slot.label}</Label>
              <div className="flex items-center gap-4">
                <div className={`${slot.size} rounded-lg bg-muted flex items-center justify-center border overflow-hidden shrink-0`}>
                  {slot.url ? (
                    <img src={buildImageUrl(slot.url)} alt={slot.alt} className="h-full w-full object-cover" />
                  ) : slot.kind === "favicon" ? (
                    <Globe className="h-5 w-5 text-muted-foreground" />
                  ) : (
                    <ImageIcon className="h-8 w-8 text-muted-foreground" />
                  )}
                </div>
                <label className="flex items-center gap-2 cursor-pointer text-sm text-primary hover:underline font-medium">
                  <Upload className="h-4 w-4" /> {uploading === slot.kind ? "Enviando..." : slot.button}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void uploadImage(slot.kind, e)}
                    disabled={uploading !== null}
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      </SettingsCard>

      <SettingsCard
        title={`Banners promocionais (${values.bannerUrls.length}/${MAX_BANNERS})`}
        description={
          <>
            Até 7 imagens. Todas são recortadas para <strong>1800 x 745 px</strong> ao enviar.
          </>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {values.bannerUrls.map((url, idx) => (
            <div key={`${url}-${idx}`} className="relative aspect-[1800/745] rounded-lg overflow-hidden border bg-muted group shadow-sm">
              <img src={buildImageUrl(url)} alt={`Banner ${idx + 1}`} className="h-full w-full object-cover" />
              <Button
                size="icon"
                variant="destructive"
                aria-label={`Remover banner ${idx + 1}`}
                className="absolute top-2 right-2 h-7 w-7 md:opacity-0 md:group-hover:opacity-100 transition-opacity"
                onClick={() => update((prev) => ({ bannerUrls: prev.bannerUrls.filter((_, i) => i !== idx) }))}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
          {values.bannerUrls.length < MAX_BANNERS && (
            <label className="flex flex-col items-center justify-center aspect-[1800/745] rounded-lg border border-dashed hover:bg-muted cursor-pointer transition-colors p-4">
              <Upload className="h-6 w-6 text-muted-foreground mb-1" />
              <span className="text-xs font-medium text-muted-foreground">
                {uploading === "banner" ? "Recortando & Enviando..." : "Enviar Banner (1800x745)"}
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleBannerUpload(e)}
                disabled={uploading !== null}
              />
            </label>
          )}
        </div>
      </SettingsCard>

      <SettingsSaveBar
        isDirty={isDirty}
        isSaving={updateSettingsMutation.isPending}
        onSave={() => void handleSave()}
        onDiscard={discard}
      />
    </div>
  );
}

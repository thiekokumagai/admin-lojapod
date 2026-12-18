import { useMemo, useState } from "react";
import { ArrowUpDown, Boxes, FileText, Filter, Image as ImageIcon, RefreshCw, ShieldAlert, Trash2 } from "lucide-react";
import { useSettings, useUpdateSettings } from "@/hooks/useSettings";
import { useSettingsDraft } from "@/hooks/useSettingsDraft";
import { uploadSettingsMedia } from "@/services/settings.service";
import { buildImageUrl } from "@/utils/image-url";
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
import { toast } from "@/components/ui/use-toast";
import type { SearchFilterGroup, SearchFilterItem } from "@/types/settings";
import { SettingsCard, SettingsLoading, SettingsSaveBar } from "./SettingsLayout";
import { useReportUnsaved } from "./UnsavedChanges";

type CatalogValues = {
  defaultProductSort: string;
  trackStockDefault: boolean;
  autoHideOutOfStock: boolean;
  enableStockAlertNotification: boolean;
  showVariationsOnCard: boolean;
  searchFilters: SearchFilterGroup[];
  ageVerificationEnabled: boolean;
  enableExchangePolicy: boolean;
  exchangePolicy: string;
};

type ToggleKey = "trackStockDefault" | "autoHideOutOfStock" | "enableStockAlertNotification" | "showVariationsOnCard";

const STOCK_TOGGLES: { key: ToggleKey; id: string; label: string; description: string }[] = [
  {
    key: "trackStockDefault",
    id: "track-stock-default",
    label: "Controlar estoque dos produtos",
    description:
      "Padrão da loja. Ligado: a venda baixa o estoque e trava quando acaba. Desligado: os produtos vendem sem limite e sem baixar estoque, e você desativa o produto quando acabar (bom para padaria e produção do dia). Cada produto pode seguir este padrão ou ter a própria regra.",
  },
  {
    key: "autoHideOutOfStock",
    id: "auto-hide-out-of-stock",
    label: "Ocultar produtos esgotados automaticamente",
    description:
      "Quando o estoque zerar após uma venda, desativa a visibilidade do produto na loja. Se desativado, o produto continua visível com o selo de esgotado. Não vale para produtos sem controle de estoque.",
  },
  {
    key: "enableStockAlertNotification",
    id: "stock-alert-notification",
    label: 'Habilitar botão "Avise-me quando chegar"',
    description:
      "Permite que os clientes deixem o WhatsApp para serem avisados quando produtos ou variações esgotadas voltarem ao estoque.",
  },
  {
    key: "showVariationsOnCard",
    id: "show-variations-on-card",
    label: "Exibir variações na listagem de produtos",
    description:
      "Quando ativado, os sabores e opções de variação são exibidos nos cards da vitrine em todos os temas. Se desativado, o cliente escolhe a variação somente após clicar para adicionar/comprar.",
  },
];

const newId = () => Math.random().toString(36).slice(2, 10);

/** Remove grupos e itens vazios antes de salvar. */
function cleanSearchFilters(groups: SearchFilterGroup[]) {
  return groups
    .map((g) => ({
      ...g,
      name: g.name.trim(),
      items: g.items.map((i) => ({ ...i, label: i.label.trim() })).filter((i) => i.label),
    }))
    .filter((g) => g.name && g.items.length > 0);
}

/** Seção "Catálogo": como os produtos aparecem e se comportam na vitrine. */
export function CatalogSettingsForm() {
  const { data: settings, isLoading } = useSettings({ forceEnable: true });
  const updateSettingsMutation = useUpdateSettings();
  const [uploadingFilterItem, setUploadingFilterItem] = useState<string | null>(null);

  const source = useMemo<CatalogValues | null>(() => {
    if (!settings) return null;
    return {
      defaultProductSort: settings.defaultProductSort || "newest",
      trackStockDefault: settings.trackStockDefault !== false,
      autoHideOutOfStock: settings.autoHideOutOfStock !== undefined ? !!settings.autoHideOutOfStock : true,
      enableStockAlertNotification:
        settings.enableStockAlertNotification !== undefined ? !!settings.enableStockAlertNotification : true,
      showVariationsOnCard: settings.showVariationsOnCard !== undefined ? !!settings.showVariationsOnCard : true,
      searchFilters: Array.isArray(settings.searchFilters) ? settings.searchFilters : [],
      ageVerificationEnabled: !!settings.ageVerificationEnabled,
      enableExchangePolicy: !!settings.enableExchangePolicy,
      exchangePolicy: settings.exchangePolicy || "",
    };
  }, [settings]);

  const { values, update, isDirty, markSaved, discard } = useSettingsDraft(source);
  useReportUnsaved("catalogo", isDirty);

  if (isLoading || !values) return <SettingsLoading label="Carregando catálogo..." />;

  const setFilters = (fn: (prev: SearchFilterGroup[]) => SearchFilterGroup[]) =>
    update((prev) => ({ searchFilters: fn(prev.searchFilters) }));

  const updateFilterGroup = (groupId: string, patch: Partial<SearchFilterGroup>) =>
    setFilters((prev) => prev.map((g) => (g.id === groupId ? { ...g, ...patch } : g)));

  const updateFilterItem = (groupId: string, itemId: string, patch: Partial<SearchFilterItem>) =>
    setFilters((prev) =>
      prev.map((g) =>
        g.id === groupId ? { ...g, items: g.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)) } : g,
      ),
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

  const handleSave = async () => {
    const payload = { ...values, searchFilters: cleanSearchFilters(values.searchFilters) };
    try {
      await updateSettingsMutation.mutateAsync(payload);
      markSaved(payload);
      // Mostra a lista já limpa (sem grupos vazios), igual ao que foi salvo.
      update({ searchFilters: payload.searchFilters });
      toast({ title: "Catálogo salvo!" });
    } catch (error) {
      const err = error as { message?: string; status?: number; data?: { code?: string; customizableProductsCount?: number } };
      toast({
        variant: "destructive",
        title: "Erro ao salvar",
        description: err?.message || "Ocorreu um erro ao salvar o catálogo.",
      });
    }
  };

  return (
    <div className="space-y-4">
      <SettingsCard
        title="Ordenação padrão dos produtos"
        description="Ordem inicial da vitrine. Destaques e promoções continuam no topo, e o cliente ainda pode trocar a ordem."
        icon={<ArrowUpDown className="h-4 w-4 text-primary" />}
      >
        <div className="max-w-xs">
          <Select
            value={values.defaultProductSort}
            onValueChange={(value) => update({ defaultProductSort: value })}
          >
            <SelectTrigger aria-label="Ordenação padrão dos produtos" className="w-full bg-white">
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
      </SettingsCard>

      <SettingsCard
        title="Estoque e disponibilidade"
        description="O que acontece quando um produto acaba."
        icon={<Boxes className="h-4 w-4 text-primary" />}
      >
        <div className="divide-y rounded-lg border">
          {STOCK_TOGGLES.map((toggle) => (
            <div key={toggle.key} className="flex items-start justify-between gap-4 p-4">
              <div className="space-y-0.5">
                <Label htmlFor={toggle.id} className="font-medium text-sm cursor-pointer select-none">
                  {toggle.label}
                </Label>
                <p className="text-xs text-muted-foreground">{toggle.description}</p>
              </div>
              <Switch
                id={toggle.id}
                checked={values[toggle.key]}
                onCheckedChange={(checked) => update({ [toggle.key]: checked } as Partial<CatalogValues>)}
              />
            </div>
          ))}
        </div>
      </SettingsCard>

      <SettingsCard
        title="Filtros da loja"
        description="Grupos (ex.: Sabor, Marca) com itens e imagem. Na loja, um ícone de filtro ao lado do menu busca pela palavra do item."
        icon={<Filter className="h-4 w-4 text-primary" />}
      >
        <div className="space-y-3">
          {values.searchFilters.map((group) => (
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
                  onClick={() => setFilters((prev) => prev.filter((g) => g.id !== group.id))}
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
                          void handleFilterItemImage(group.id, item.id, e.target.files?.[0]);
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
                      onClick={() =>
                        setFilters((prev) =>
                          prev.map((g) =>
                            g.id === group.id ? { ...g, items: g.items.filter((i) => i.id !== item.id) } : g,
                          ),
                        )
                      }
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setFilters((prev) =>
                      prev.map((g) =>
                        g.id === group.id ? { ...g, items: [...g.items, { id: newId(), label: "" }] } : g,
                      ),
                    )
                  }
                >
                  + Adicionar item
                </Button>
              </div>
            </div>
          ))}

          <Button
            type="button"
            variant="outline"
            onClick={() => setFilters((prev) => [...prev, { id: newId(), name: "", items: [] }])}
          >
            + Adicionar grupo de filtro
          </Button>
        </div>
      </SettingsCard>

      <SettingsCard
        title="Maiores de 18 anos"
        description='Ligado: a loja pergunta "Você tem 18 anos ou mais?" toda vez que o cliente entra.'
        icon={<ShieldAlert className="h-4 w-4 text-primary" />}
      >
        <div className="flex items-center gap-2">
          <Switch
            id="age-verification-enabled"
            checked={values.ageVerificationEnabled}
            onCheckedChange={(checked) => update({ ageVerificationEnabled: checked })}
          />
          <Label htmlFor="age-verification-enabled" className="font-normal text-sm cursor-pointer select-none">
            Loja com produtos para maiores de 18 anos
          </Label>
        </div>
      </SettingsCard>

      <SettingsCard
        title="Política de trocas"
        description="Página com as regras de troca e devolução na loja."
        icon={<FileText className="h-4 w-4 text-primary" />}
      >
        <div className="flex items-center gap-2">
          <Switch
            id="enable-exchange-policy"
            checked={values.enableExchangePolicy}
            onCheckedChange={(checked) => update({ enableExchangePolicy: checked })}
          />
          <Label htmlFor="enable-exchange-policy" className="font-normal text-sm cursor-pointer select-none">
            Ativar página de Política de Trocas na loja
          </Label>
        </div>
        {values.enableExchangePolicy && (
          <div className="space-y-2 animate-in fade-in slide-in-from-top-2 duration-300">
            <Label htmlFor="exchange-policy" className="font-medium">Texto da Política</Label>
            <Textarea
              id="exchange-policy"
              placeholder="Descreva aqui as regras de trocas, prazos e condições para devolução de produtos..."
              value={values.exchangePolicy}
              onChange={(e) => update({ exchangePolicy: e.target.value })}
              className="min-h-[120px]"
            />
            <p className="text-xs text-muted-foreground">
              Este texto será exibido na página de Política de Trocas da sua loja.
            </p>
          </div>
        )}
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

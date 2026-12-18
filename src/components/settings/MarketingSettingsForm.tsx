import { useMemo } from "react";
import { Megaphone } from "lucide-react";
import { useSettings, useUpdateSettings } from "@/hooks/useSettings";
import { useSettingsDraft } from "@/hooks/useSettingsDraft";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/use-toast";
import { SettingsCard, SettingsLoading, SettingsSaveBar } from "./SettingsLayout";
import { useReportUnsaved } from "./UnsavedChanges";

type MarketingValues = {
  facebookPixelEnabled: boolean;
  pixelId: string;
  facebookConversionsApiEnabled: boolean;
  facebookConversionsToken: string;
};

/** Seção "Marketing": Pixel da Meta e API de Conversões. */
export function MarketingSettingsForm() {
  const { data: settings, isLoading } = useSettings({ forceEnable: true });
  const updateSettingsMutation = useUpdateSettings();

  const source = useMemo<MarketingValues | null>(() => {
    if (!settings) return null;
    return {
      facebookPixelEnabled: !!settings.facebookPixelEnabled,
      pixelId: settings.pixelId || "",
      facebookConversionsApiEnabled: !!settings.facebookConversionsApiEnabled,
      facebookConversionsToken: settings.facebookConversionsToken || "",
    };
  }, [settings]);

  const { values, update, isDirty, markSaved, discard } = useSettingsDraft(source);
  useReportUnsaved("marketing", isDirty);

  if (isLoading || !values) return <SettingsLoading label="Carregando marketing..." />;

  const handleSave = async () => {
    try {
      await updateSettingsMutation.mutateAsync({
        facebookPixelEnabled: values.facebookPixelEnabled,
        pixelId: values.pixelId,
        facebookConversionsApiEnabled: values.facebookConversionsApiEnabled,
        facebookConversionsToken: values.facebookConversionsToken || null,
      });
      markSaved(values);
      toast({ title: "Marketing salvo!" });
    } catch (error) {
      const err = error as { message?: string; status?: number; data?: { code?: string; customizableProductsCount?: number } };
      toast({
        variant: "destructive",
        title: "Erro ao salvar",
        description: err?.message || "Ocorreu um erro ao salvar as configurações de marketing.",
      });
    }
  };

  return (
    <div className="space-y-4">
      <SettingsCard
        title="Meta (Facebook)"
        description="Envie eventos da navegação na loja para otimizar seus anúncios."
        icon={<Megaphone className="h-4 w-4 text-primary" />}
      >
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Switch
              id="facebook-pixel-enabled"
              checked={values.facebookPixelEnabled}
              onCheckedChange={(checked) => update({ facebookPixelEnabled: checked })}
            />
            <Label htmlFor="facebook-pixel-enabled" className="font-medium cursor-pointer">Pixel</Label>
          </div>
          <div>
            <Label htmlFor="facebook-pixel-id" className="text-xs text-muted-foreground">Identificação do Pixel</Label>
            <Input
              id="facebook-pixel-id"
              value={values.pixelId}
              onChange={(e) => update({ pixelId: e.target.value })}
              placeholder="Ex: 968087525680420"
              className="mt-1"
              disabled={!values.facebookPixelEnabled}
            />
          </div>
        </div>

        <div className="space-y-2 pt-4 border-t">
          <div className="flex items-center gap-2">
            <Switch
              id="facebook-capi-enabled"
              checked={values.facebookConversionsApiEnabled}
              onCheckedChange={(checked) => update({ facebookConversionsApiEnabled: checked })}
            />
            <Label htmlFor="facebook-capi-enabled" className="font-medium cursor-pointer">API de Conversões</Label>
          </div>
          <div>
            <Label htmlFor="facebook-capi-token" className="text-xs text-muted-foreground flex items-center gap-1">
              Token da API de Conversões
              <span
                title="Token do Meta para envio de eventos server-side via Conversions API"
                className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-muted text-muted-foreground text-[10px] font-bold cursor-help"
              >
                ?
              </span>
            </Label>
            <Input
              id="facebook-capi-token"
              value={values.facebookConversionsToken}
              onChange={(e) => update({ facebookConversionsToken: e.target.value })}
              placeholder="Ex: EAATEOiZAha9oBSe..."
              type="text"
              autoComplete="off"
              className="mt-1"
              disabled={!values.facebookConversionsApiEnabled}
            />
          </div>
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

import type { ReactNode } from "react";
import { Save, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** Bloco padrão de uma seção: título, uma linha de explicação e o conteúdo. */
export function SettingsCard({
  title,
  description,
  icon,
  children,
  className,
}: {
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardContent className="p-5 space-y-4">
        <div className="space-y-1">
          <h3 className="flex items-center gap-2 text-base font-semibold text-foreground">
            {icon}
            {title}
          </h3>
          {description && <p className="text-xs text-muted-foreground">{description}</p>}
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

/**
 * Barra de salvar no fim da seção; com alteração pendente fica fixa no rodapé (acima da barra do celular).
 * O botão Salvar fica sempre disponível (só desativa durante o envio); a mensagem
 * "Alterações não salvas" e o Descartar aparecem só quando há algo pendente.
 */
export function SettingsSaveBar({
  isDirty,
  isSaving,
  onSave,
  onDiscard,
  saveLabel = "Salvar",
}: {
  isDirty: boolean;
  isSaving: boolean;
  onSave: () => void;
  onDiscard?: () => void;
  saveLabel?: string;
}) {
  return (
    // Sem alteração, a barra fica no fim da seção, separada do último cartão.
    // Com alteração, ela gruda no rodapé da tela para o Salvar ficar sempre à mão.
    <div
      className={cn(
        "!mt-6 flex items-center justify-between gap-3 rounded-xl border px-4 py-3",
        isDirty
          ? "sticky z-30 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-4 border-amber-300 bg-amber-50/95 shadow-lg backdrop-blur"
          : "bg-muted/40",
      )}
      role="region"
      aria-label="Salvar alterações"
    >
      <p className={cn("text-xs font-medium", isDirty ? "text-amber-700" : "text-muted-foreground")}>
        {isDirty ? "Alterações não salvas" : "Tudo salvo"}
      </p>
      <div className="flex items-center gap-2">
        {isDirty && onDiscard && (
          <Button type="button" variant="ghost" size="sm" onClick={onDiscard} disabled={isSaving}>
            <Undo2 className="h-4 w-4 mr-1" />
            Descartar
          </Button>
        )}
        <Button type="button" size="sm" onClick={onSave} disabled={isSaving}>
          <Save className="h-4 w-4 mr-1" />
          {isSaving ? "Salvando..." : saveLabel}
        </Button>
      </div>
    </div>
  );
}

export function SettingsLoading({ label = "Carregando configurações..." }: { label?: string }) {
  return (
    <Card>
      <CardContent className="p-5 text-center text-muted-foreground">{label}</CardContent>
    </Card>
  );
}

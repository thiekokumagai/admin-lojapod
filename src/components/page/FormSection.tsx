import { useId, type FormEvent, type ReactNode } from "react";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * Bloco de formulário: título, uma linha de explicação, os campos e um "Salvar" no fim,
 * no mesmo desenho dos cartões das Configurações.
 * Com `onSubmit`, vira um `<form>` (Enter envia); sem ele, só agrupa campos.
 */
export function FormSection({
  title,
  description,
  icon,
  children,
  onSubmit,
  isSaving = false,
  saveLabel = "Salvar",
  footer,
  className,
}: {
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  children: ReactNode;
  onSubmit?: () => void;
  isSaving?: boolean;
  saveLabel?: string;
  /** Substitui o rodapé padrão (ex.: Cancelar + Salvar). */
  footer?: ReactNode;
  className?: string;
}) {
  const titleId = useId();
  const content = (
    <CardContent className="space-y-4 p-5">
      <div className="space-y-1">
        <h2 id={titleId} className="flex items-center gap-2 text-base font-semibold text-foreground">
          {icon && (
            <span aria-hidden="true" className="shrink-0 [&_svg]:h-4 [&_svg]:w-4">
              {icon}
            </span>
          )}
          {title}
        </h2>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      {children}
      {(footer || onSubmit) && (
        <div className="flex justify-end gap-2 border-t pt-4">
          {footer ?? (
            <Button type="submit" disabled={isSaving}>
              <Save aria-hidden="true" />
              {isSaving ? "Salvando..." : saveLabel}
            </Button>
          )}
        </div>
      )}
    </CardContent>
  );

  if (!onSubmit) {
    return (
      <Card className={className}>
        <section aria-labelledby={titleId}>{content}</section>
      </Card>
    );
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isSaving) onSubmit();
  };

  return (
    <Card className={cn(className)}>
      <form aria-labelledby={titleId} onSubmit={handleSubmit}>
        {content}
      </form>
    </Card>
  );
}

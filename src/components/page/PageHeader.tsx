import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export type PageHeaderMoreAction = {
  label: string;
  onSelect: () => void;
  icon?: ReactNode;
  /** Ação que apaga ou desfaz algo: fica em vermelho e separada das outras, no fim do menu. */
  destructive?: boolean;
  disabled?: boolean;
};

/**
 * Cabeçalho padrão de tela: um único `<h1>`, descrição opcional,
 * uma ação principal e as ações secundárias no menu "Mais opções".
 */
export function PageHeader({
  title,
  description,
  icon,
  backTo,
  backLabel = "Voltar",
  primaryAction,
  moreActions,
  children,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  /** Ícone decorativo ao lado do título (fica escondido do leitor de tela). */
  icon?: ReactNode;
  /** Rota de volta, para telas de detalhe. */
  backTo?: string;
  backLabel?: string;
  /** Uma só ação principal (ex.: botão "Novo cupom"). */
  primaryAction?: ReactNode;
  moreActions?: PageHeaderMoreAction[];
  /** Conteúdo extra abaixo do título (ex.: selos de status de um pedido). */
  children?: ReactNode;
  className?: string;
}) {
  const regular = moreActions?.filter((a) => !a.destructive) ?? [];
  const destructive = moreActions?.filter((a) => a.destructive) ?? [];
  const hasMore = regular.length + destructive.length > 0;

  return (
    <header className={cn("flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between", className)}>
      <div className="flex min-w-0 items-start gap-3">
        {backTo && (
          <Button asChild variant="ghost" size="icon" className="mt-0.5 shrink-0">
            <Link to={backTo} aria-label={backLabel}>
              <ArrowLeft aria-hidden="true" />
            </Link>
          </Button>
        )}
        <div className="min-w-0 space-y-1">
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground">
            {icon && (
              <span aria-hidden="true" className="shrink-0 text-primary [&_svg]:h-6 [&_svg]:w-6">
                {icon}
              </span>
            )}
            <span className="min-w-0 break-words">{title}</span>
          </h1>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
          {children}
        </div>
      </div>

      {(primaryAction || hasMore) && (
        <div className="flex shrink-0 items-center gap-2">
          {primaryAction}
          {hasMore && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label="Mais opções">
                  <MoreHorizontal aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {regular.map((action) => (
                  <DropdownMenuItem
                    key={action.label}
                    onSelect={action.onSelect}
                    disabled={action.disabled}
                    className="gap-2"
                  >
                    {action.icon}
                    {action.label}
                  </DropdownMenuItem>
                ))}
                {regular.length > 0 && destructive.length > 0 && <DropdownMenuSeparator />}
                {destructive.map((action) => (
                  <DropdownMenuItem
                    key={action.label}
                    onSelect={action.onSelect}
                    disabled={action.disabled}
                    className="gap-2 text-destructive focus:text-destructive"
                  >
                    {action.icon}
                    {action.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      )}
    </header>
  );
}

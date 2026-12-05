import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { StockTrackingMode } from "@/utils/stock-tracking";

type Props = {
  value: StockTrackingMode;
  onChange: (mode: StockTrackingMode) => void;
  /** Padrão da loja (Configurações → Estoque e Disponibilidade). */
  storeDefault: boolean;
};

/**
 * Exceção por produto ao controle de estoque da loja.
 * "Não controlar" vende sem limite e sem baixar estoque: o lojista desativa o produto quando acabar.
 */
export function ProductStockTrackingField({ value, onChange, storeDefault }: Props) {
  const effective = value === "inherit" ? storeDefault : value === "track";

  return (
    <div className="rounded-3xl border bg-card p-6 shadow-sm space-y-3">
      <div className="space-y-1">
        <Label htmlFor="product-stock-tracking" className="text-xl font-bold">
          Controle de estoque
        </Label>
        <p className="text-sm text-muted-foreground">
          {effective
            ? "A venda baixa o estoque e o produto trava quando acaba."
            : "Vende sem limite e sem baixar estoque. Quando acabar, desative o produto (chave Ativo/Inativo)."}
        </p>
      </div>
      <Select value={value} onValueChange={(v) => onChange(v as StockTrackingMode)}>
        <SelectTrigger id="product-stock-tracking" className="sm:max-w-sm">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="inherit">
            Seguir a loja ({storeDefault ? "controla" : "não controla"})
          </SelectItem>
          <SelectItem value="track">Sempre controlar</SelectItem>
          <SelectItem value="untracked">Não controlar (vende sem limite)</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}

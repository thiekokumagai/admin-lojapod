import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Combo, ComboItemResponse } from "@/services/combo.service";
import { getProductById } from "@/services/product.service";
import type { ProductItem } from "@/types/product";
import {
  comboItemsWithoutFixedVariation,
  productItemLabel,
  variationItems,
  type ComboSelection,
} from "@/utils/combo-variation";

interface Slot {
  comboItem: ComboItemResponse;
  options: ProductItem[];
  /** false = produto sem controle de estoque (toda variação serve). */
  stockTracked: boolean;
}

interface ComboVariationDialogProps {
  /** Combo que precisa de escolha; null fecha o diálogo. */
  combo: Combo | null;
  onCancel: () => void;
  /** Escolhas feitas (vazio quando nenhum item do combo tem variação para escolher). */
  onConfirm: (combo: Combo, selections: ComboSelection[]) => void;
}

/** Pedido manual: escolhe a variação de cada item do combo que não tem variação fixa, como o cliente faz na loja. */
export function ComboVariationDialog({ combo, onCancel, onConfirm }: ComboVariationDialogProps) {
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!combo) return;
    let active = true;
    setSlots(null);
    setError(null);
    setPicked({});
    const free = comboItemsWithoutFixedVariation(combo);
    Promise.all(
      free.map(async (comboItem) => {
        const product = await getProductById(comboItem.productId);
        return { comboItem, options: variationItems(product.items), stockTracked: product.stockTracked !== false };
      }),
    )
      .then((loaded) => {
        if (!active) return;
        const needed = loaded.filter((s) => s.options.length > 0);
        if (needed.length === 0) {
          onConfirm(combo, []);
          return;
        }
        setSlots(needed);
      })
      .catch(() => {
        if (active) setError("Não foi possível carregar as variações dos produtos do combo.");
      });
    return () => {
      active = false;
    };
    // onConfirm muda a cada render do pai; recarrega só quando troca o combo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [combo]);

  const complete = !!slots && slots.every((s) => picked[s.comboItem.productId]);

  const confirm = () => {
    if (!combo || !slots || !complete) return;
    onConfirm(
      combo,
      slots.map((s) => {
        const item = s.options.find((o) => o.id === picked[s.comboItem.productId])!;
        return {
          productId: s.comboItem.productId,
          productItemId: item.id,
          variation: productItemLabel(item),
          productName: s.comboItem.productName,
        };
      }),
    );
  };

  return (
    <Dialog open={!!combo} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Escolha as variações do combo</DialogTitle>
          <DialogDescription>Selecione a variação de cada produto do combo "{combo?.name}".</DialogDescription>
        </DialogHeader>

        {error ? (
          <p className="text-sm text-rose-600">{error}</p>
        ) : !slots ? (
          <div className="flex items-center gap-2 text-sm text-slate-500 py-6 justify-center">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando variações...
          </div>
        ) : (
          <div className="space-y-4 mt-2">
            {slots.map(({ comboItem, options, stockTracked }) => (
              <div key={comboItem.productId} className="space-y-2">
                <div className="text-sm font-semibold text-slate-700">
                  {comboItem.quantity > 1 ? `${comboItem.quantity}x ` : ""}
                  {comboItem.productName}
                </div>
                <div className="grid gap-2">
                  {options.map((item) => {
                    const available = !stockTracked || item.stock >= comboItem.quantity;
                    const selected = picked[comboItem.productId] === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={!available}
                        aria-pressed={selected}
                        onClick={() => setPicked((prev) => ({ ...prev, [comboItem.productId]: item.id }))}
                        className={`flex items-center justify-between p-3 rounded-lg border text-left ${
                          selected
                            ? "border-indigo-500 bg-indigo-50"
                            : available
                              ? "border-slate-200 hover:bg-slate-50"
                              : "opacity-50 border-slate-100 bg-slate-50 cursor-not-allowed"
                        }`}
                      >
                        <span className="font-medium text-slate-800">{productItemLabel(item)}</span>
                        <span className="text-sm text-slate-500">
                          {stockTracked ? `${item.stock} em estoque` : "Sem controle de estoque"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            Cancelar
          </Button>
          <Button onClick={confirm} disabled={!complete}>
            Adicionar combo
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

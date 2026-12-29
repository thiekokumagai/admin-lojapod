import { useState } from "react";
import { Download, Plus, Tag, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  FormSection,
  ListPage,
  ORDER_STATUS,
  OrderStatusBadge,
  PageHeader,
  PageShell,
  PaymentStatusBadge,
  StatusBadge,
  useConfirm,
} from "@/components/page";
import type { OrderStatus } from "@/types/order";

type DemoState = "conteudo" | "carregando" | "erro" | "vazio";

const DEMO_ROWS = [
  { code: "BEMVINDO10", discount: "10%", active: true },
  { code: "FRETEGRATIS", discount: "Frete", active: false },
];

/**
 * Vitrine do kit `components/page`. Só existe em desenvolvimento (rota /dev/pecas):
 * mostra cada peça e os estados da lista, com dados de exemplo, sem chamar a API.
 */
export default function PageKitShowcasePage() {
  const [state, setState] = useState<DemoState>("conteudo");
  const [name, setName] = useState("Pod & Mais");
  const [saving, setSaving] = useState(false);
  const { confirm, confirmDialog } = useConfirm();

  const handleDelete = async () => {
    const ok = await confirm({
      title: "Excluir cupom BEMVINDO10?",
      description: "Quem já usou não perde o desconto. Isso não pode ser desfeito.",
      confirmLabel: "Excluir",
      destructive: true,
    });
    if (ok) toast.success("Cupom excluído (exemplo).");
  };

  return (
    <PageShell>
      <PageHeader
        title="Vitrine de peças"
        description="Exemplos do kit de telas. Só aparece em desenvolvimento."
        icon={<Tag />}
        primaryAction={
          <Button onClick={() => toast.success("Ação principal (exemplo).")}>
            <Plus aria-hidden="true" />
            Novo cupom
          </Button>
        }
        moreActions={[
          { label: "Exportar", icon: <Download className="h-4 w-4" />, onSelect: () => toast("Exportar (exemplo).") },
          { label: "Excluir todos", icon: <Trash2 className="h-4 w-4" />, destructive: true, onSelect: handleDelete },
        ]}
      />

      <section aria-labelledby="vitrine-lista" className="space-y-3">
        <h2 id="vitrine-lista" className="text-lg font-semibold">
          ListPage
        </h2>
        <div role="group" aria-label="Estado da lista" className="flex flex-wrap gap-2">
          {(["conteudo", "carregando", "erro", "vazio"] as const).map((s) => (
            <Button key={s} size="sm" variant={state === s ? "default" : "outline"} aria-pressed={state === s} onClick={() => setState(s)}>
              {s}
            </Button>
          ))}
        </div>
        <ListPage
          filters={<Input placeholder="Buscar cupom" aria-label="Buscar cupom" className="sm:max-w-xs" />}
          isLoading={state === "carregando"}
          isError={state === "erro"}
          error={new Error("Sem conexão com o servidor.")}
          onRetry={() => setState("conteudo")}
          isEmpty={state === "vazio"}
          empty={{
            title: "Nenhum cupom ainda",
            description: "Crie o primeiro para oferecer desconto aos clientes.",
            action: <Button size="sm">Novo cupom</Button>,
          }}
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Código</TableHead>
                <TableHead>Desconto</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {DEMO_ROWS.map((row) => (
                <TableRow key={row.code}>
                  <TableCell className="font-medium">{row.code}</TableCell>
                  <TableCell>{row.discount}</TableCell>
                  <TableCell>
                    <StatusBadge tone={row.active ? "success" : "neutral"}>{row.active ? "Ativo" : "Pausado"}</StatusBadge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon" aria-label={`Excluir ${row.code}`} onClick={handleDelete}>
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </ListPage>
      </section>

      <section aria-labelledby="vitrine-selos" className="space-y-3">
        <h2 id="vitrine-selos" className="text-lg font-semibold">
          StatusBadge
        </h2>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(ORDER_STATUS) as OrderStatus[]).map((s) => (
            <OrderStatusBadge key={s} status={s} />
          ))}
          <PaymentStatusBadge status="PAID" />
          <PaymentStatusBadge status="PENDING" />
        </div>
      </section>

      <FormSection
        title="FormSection"
        description="Bloco de formulário com Salvar no fim. Enter também envia."
        isSaving={saving}
        onSubmit={() => {
          setSaving(true);
          setTimeout(() => {
            setSaving(false);
            toast.success("Salvo (exemplo).");
          }, 800);
        }}
      >
        <div className="space-y-2">
          <Label htmlFor="vitrine-nome">Nome da loja</Label>
          <Input id="vitrine-nome" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
      </FormSection>

      {confirmDialog}
    </PageShell>
  );
}

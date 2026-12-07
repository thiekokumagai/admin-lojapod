import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Link2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/services/api";
import { useSettings } from "@/hooks/useSettings";
import { getStoreUrl } from "@/utils/store-url";
import {
  buildReferralShareUrl,
  copyPendingTextWithFallback,
  copyTextWithFallback,
  referralsService,
} from "@/services/referrals.service";

interface CopyReferralLinkButtonProps {
  phone?: string | null;
  customerId?: string;
  existingCode?: string;
  compact?: boolean;
  className?: string;
}

export function CopyReferralLinkButton({
  phone,
  customerId,
  existingCode,
  compact = false,
  className = "",
}: CopyReferralLinkButtonProps) {
  const { data: settings } = useSettings();
  const storeId = (settings as { storeId?: string } | undefined)?.storeId;
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const codeRef = useRef<string | undefined>(undefined);
  const pendingCodeRef = useRef<Promise<string> | null>(null);

  const { data: storeInfo } = useQuery<{ subdomain?: string; customDomain?: string | null }>({
    queryKey: ["store-public-info", storeId],
    queryFn: async () => {
      const res = await apiFetch(`/stores/${storeId}`);
      if (!res.ok) return {};
      return res.json();
    },
    enabled: !!storeId,
    staleTime: 1000 * 60 * 10,
  });

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  if (!existingCode && !phone) return null;

  // Reaproveita a mesma requisição entre o pointerdown (pré-carga) e o click.
  const getCodePromise = (): Promise<string> => {
    const knownCode = existingCode || codeRef.current;
    if (knownCode) return Promise.resolve(knownCode);
    if (!pendingCodeRef.current) {
      pendingCodeRef.current = referralsService
        .getOrCreateCustomerCode({ phone: phone as string, customerId })
        .then((res) => {
          if (!res?.code) throw new Error("Não foi possível obter o código de indicação.");
          codeRef.current = res.code;
          return res.code;
        })
        .finally(() => {
          pendingCodeRef.current = null;
        });
    }
    return pendingCodeRef.current;
  };

  // O dedo encosta (pointerdown) antes do click: já começa a buscar o código.
  const handlePointerDown = () => {
    if (existingCode || codeRef.current || loading) return;
    getCodePromise().catch(() => {
      // o erro é mostrado no click
    });
  };

  const handleClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (loading) return;

    const baseUrl = getStoreUrl(storeInfo?.subdomain, storeInfo?.customDomain);
    if (!baseUrl || baseUrl === "#") {
      toast.error("URL pública da loja não encontrada.");
      return;
    }

    const markCopied = (shareUrl: string) => {
      setCopied(true);
      toast.success("Link de indicação copiado!", { description: shareUrl });
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 2000);
    };

    const codePromise = getCodePromise();
    const urlPromise = codePromise.then((code) => buildReferralShareUrl(baseUrl, code));

    // A cópia precisa começar aqui, ainda dentro do toque (antes de qualquer await),
    // senão Safari/iOS e alguns Androids bloqueiam o acesso à área de transferência.
    const copyPromise = copyPendingTextWithFallback(urlPromise);

    setLoading(true);
    try {
      const shareUrl = await urlPromise;
      const ok = await copyPromise;
      if (ok) {
        markCopied(shareUrl);
      } else {
        // Novo toque = nova permissão; o link já está pronto, então copia na hora.
        toast.error("Não foi possível copiar automaticamente.", {
          description: shareUrl,
          duration: 15000,
          action: {
            label: "Copiar",
            onClick: async () => {
              if (await copyTextWithFallback(shareUrl)) markCopied(shareUrl);
              else toast.error("Copie manualmente: " + shareUrl, { duration: 20000 });
            },
          },
        });
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Erro ao gerar link de indicação.");
    } finally {
      setLoading(false);
    }
  };

  if (compact) {
    return (
      <button
        type="button"
        onClick={handleClick}
        onPointerDown={handlePointerDown}
        disabled={loading}
        title={copied ? "Link copiado!" : "Copiar link de indicação"}
        aria-label={copied ? "Link de indicação copiado" : "Copiar link de indicação"}
        className={`inline-flex items-center gap-1 h-8 px-2.5 rounded-full border text-[11px] font-semibold transition-colors shrink-0 ${
          copied
            ? "bg-emerald-50 border-emerald-300 text-emerald-700"
            : "bg-violet-50 border-violet-200/80 text-violet-700 hover:bg-violet-100"
        } ${className}`}
      >
        {loading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
        ) : copied ? (
          <Check className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <Link2 className="h-3.5 w-3.5 shrink-0" />
        )}
        <span>{copied ? "Copiado!" : "Indicação"}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      onPointerDown={handlePointerDown}
      disabled={loading}
      title="Copiar link de indicação"
      className={`inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl border text-xs font-bold transition-all shadow-sm shrink-0 ${
        copied
          ? "bg-emerald-50 border-emerald-300 text-emerald-700"
          : "bg-violet-50 border-violet-200 text-violet-700 hover:bg-violet-100"
      } ${className}`}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin shrink-0" />
      ) : copied ? (
        <Check className="h-4 w-4 shrink-0" />
      ) : (
        <Link2 className="h-4 w-4 shrink-0" />
      )}
      <span>{copied ? "Copiado!" : "Copiar link de indicação"}</span>
    </button>
  );
}

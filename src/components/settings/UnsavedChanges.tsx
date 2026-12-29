import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import type { ConfirmOptions } from "@/components/page";

/**
 * Registro de seções com alteração não salva na tela de Configurações.
 * Cada formulário avisa se está "sujo"; a página usa isso para pedir confirmação
 * antes de trocar de seção, sair por um link do admin ou fechar/recarregar a aba.
 */
type UnsavedChangesValue = {
  hasUnsavedChanges: boolean;
  setDirty: (key: string, dirty: boolean) => void;
};

const UnsavedChangesContext = createContext<UnsavedChangesValue | null>(null);

export const LEAVE_WITH_UNSAVED_MESSAGE =
  "Você tem alterações não salvas. Sair mesmo assim? As alterações serão perdidas.";

/** Pergunta padrão ao sair com alteração pendente (mesmos textos da troca de seção). */
export const LEAVE_WITH_UNSAVED_CONFIRM: ConfirmOptions = {
  title: "Alterações não salvas",
  description: LEAVE_WITH_UNSAVED_MESSAGE,
  confirmLabel: "Sair sem salvar",
  cancelLabel: "Continuar editando",
};

export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const [dirtyKeys, setDirtyKeys] = useState<Set<string>>(() => new Set());

  const setDirty = useCallback((key: string, dirty: boolean) => {
    setDirtyKeys((prev) => {
      if (prev.has(key) === dirty) return prev;
      const next = new Set(prev);
      if (dirty) next.add(key);
      else next.delete(key);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ hasUnsavedChanges: dirtyKeys.size > 0, setDirty }),
    [dirtyKeys, setDirty],
  );

  return <UnsavedChangesContext.Provider value={value}>{children}</UnsavedChangesContext.Provider>;
}

export function useUnsavedChanges() {
  return useContext(UnsavedChangesContext);
}

/** Um formulário informa se tem alteração pendente. Fora do provider (ex.: testes isolados) não faz nada. */
export function useReportUnsaved(key: string, dirty: boolean) {
  const ctx = useContext(UnsavedChangesContext);
  const setDirty = ctx?.setDirty;
  useEffect(() => {
    if (!setDirty) return;
    setDirty(key, dirty);
  }, [key, dirty, setDirty]);
  useEffect(() => {
    if (!setDirty) return;
    return () => setDirty(key, false);
  }, [key, setDirty]);
}

/**
 * Com alteração pendente:
 * - fechar ou recarregar a aba mostra o aviso do navegador;
 * - clicar num link interno do admin (menu lateral, barra inferior) pede confirmação.
 * O app usa BrowserRouter, que não tem bloqueio de navegação; por isso o clique
 * é interceptado na fase de captura, antes do react-router tratar o link.
 */
export function useLeaveGuard(active: boolean, ask: (options: ConfirmOptions) => Promise<boolean>) {
  const activeRef = useRef(active);
  activeRef.current = active;
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const askRef = useRef(ask);
  askRef.current = ask;

  useEffect(() => {
    if (!active) return;

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    const onClickCapture = (event: MouseEvent) => {
      if (!activeRef.current || event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      if (anchor.dataset.settingsSection !== undefined) return; // troca de seção: tratada pela página
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      // A pergunta é assíncrona (diálogo do kit): segura o clique e, se confirmar, navega pelo router.
      event.preventDefault();
      event.stopPropagation();
      void askRef.current(LEAVE_WITH_UNSAVED_CONFIRM).then((leave) => {
        if (leave) navigateRef.current(url.pathname + url.search + url.hash);
      });
    };

    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClickCapture, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClickCapture, true);
    };
  }, [active]);
}

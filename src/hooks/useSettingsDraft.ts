import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/**
 * Rascunho local de uma seção de configurações.
 *
 * - `values` é o que o usuário está editando; `isDirty` compara com o último valor salvo.
 * - Quando a fonte (settings da API) muda e a seção NÃO tem alteração pendente, o
 *   rascunho acompanha a fonte. Assim, salvar outra seção (que recarrega `settings`)
 *   não apaga o que o usuário está digitando aqui.
 * - `markSaved()` após salvar: o valor atual vira a nova referência.
 */
export function useSettingsDraft<T>(source: T | null) {
  const [baseline, setBaseline] = useState<T | null>(source);
  const [values, setValues] = useState<T | null>(source);

  const baselineKey = useMemo(() => (baseline === null ? "" : JSON.stringify(baseline)), [baseline]);
  const valuesKey = useMemo(() => (values === null ? "" : JSON.stringify(values)), [values]);
  const isDirty = baseline !== null && baselineKey !== valuesKey;

  const dirtyRef = useRef(isDirty);
  dirtyRef.current = isDirty;
  const valuesRef = useRef(values);
  valuesRef.current = values;

  const sourceKey = source === null ? "" : JSON.stringify(source);
  useEffect(() => {
    if (source === null || dirtyRef.current) return;
    setBaseline(source);
    setValues(source);
    // sourceKey cobre mudanças de conteúdo; o objeto `source` muda a cada render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceKey]);

  const update = useCallback((patch: Partial<T> | ((prev: T) => Partial<T>)) => {
    setValues((prev) => {
      if (prev === null) return prev;
      const next = typeof patch === "function" ? patch(prev) : patch;
      return { ...prev, ...next };
    });
  }, []);

  /** O que foi enviado vira a referência. Recebe o valor enviado para não marcar como salvo algo digitado durante o envio. */
  const markSaved = useCallback((saved?: T) => {
    setBaseline(saved ?? valuesRef.current);
  }, []);

  const discard = useCallback(() => {
    setValues(baseline);
  }, [baseline]);

  return { values, update, isDirty, markSaved, discard };
}

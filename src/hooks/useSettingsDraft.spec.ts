import { describe, it, expect } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useSettingsDraft } from "./useSettingsDraft";

type V = { a: string; b: string };

describe("useSettingsDraft", () => {
  it("começa limpo e fica sujo ao editar; voltar ao valor original limpa", () => {
    const { result } = renderHook(({ src }) => useSettingsDraft<V>(src), { initialProps: { src: { a: "1", b: "x" } } });
    expect(result.current.isDirty).toBe(false);
    act(() => result.current.update({ a: "2" }));
    expect(result.current.isDirty).toBe(true);
    act(() => result.current.update({ a: "1" }));
    expect(result.current.isDirty).toBe(false);
  });

  it("acompanha o servidor quando não há edição pendente", () => {
    const { result, rerender } = renderHook(({ src }) => useSettingsDraft<V>(src), {
      initialProps: { src: { a: "1", b: "x" } as V | null },
    });
    rerender({ src: { a: "1", b: "y" } });
    expect(result.current.values).toEqual({ a: "1", b: "y" });
  });

  it("não apaga o que está sendo digitado quando outra seção salva e os dados recarregam", () => {
    const { result, rerender } = renderHook(({ src }) => useSettingsDraft<V>(src), {
      initialProps: { src: { a: "1", b: "x" } as V | null },
    });
    act(() => result.current.update({ a: "digitando" }));
    rerender({ src: { a: "1", b: "y" } });
    expect(result.current.values?.a).toBe("digitando");
    expect(result.current.isDirty).toBe(true);
  });

  it("espera os dados chegarem (null) e depois carrega", () => {
    const { result, rerender } = renderHook(({ src }) => useSettingsDraft<V>(src), {
      initialProps: { src: null as V | null },
    });
    expect(result.current.values).toBeNull();
    expect(result.current.isDirty).toBe(false);
    rerender({ src: { a: "1", b: "x" } });
    expect(result.current.values).toEqual({ a: "1", b: "x" });
  });

  it("markSaved e discard", () => {
    const { result } = renderHook(() => useSettingsDraft<V>({ a: "1", b: "x" }));
    act(() => result.current.update({ a: "2" }));
    act(() => result.current.markSaved());
    expect(result.current.isDirty).toBe(false);
    act(() => result.current.update({ b: "z" }));
    act(() => result.current.discard());
    expect(result.current.values).toEqual({ a: "2", b: "x" });
  });
});

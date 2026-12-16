"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** Atualiza a query string sem recarregar a página (filtros aplicados na hora). */
export function useUrlParams() {
  const router = useRouter();
  const caminho = usePathname();
  const params = useSearchParams();
  const [pendente, iniciar] = React.useTransition();

  const definir = React.useCallback(
    (mudancas: Record<string, string | number | null | undefined>, opcoes: { manterPagina?: boolean } = {}) => {
      const novo = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(mudancas)) {
        if (v === null || v === undefined || v === "") novo.delete(k);
        else novo.set(k, String(v));
      }
      if (!opcoes.manterPagina && !("pagina" in mudancas)) novo.delete("pagina");
      const qs = novo.toString();
      iniciar(() => router.replace(qs ? `${caminho}?${qs}` : caminho, { scroll: false }));
    },
    [params, router, caminho],
  );

  return { params, definir, pendente };
}

export function useDebounce<T>(valor: T, atraso = 350): T {
  const [v, setV] = React.useState(valor);
  React.useEffect(() => {
    const t = setTimeout(() => setV(valor), atraso);
    return () => clearTimeout(t);
  }, [valor, atraso]);
  return v;
}

import { EsqueletoCabecalho } from "@/components/carregamento/carregando";
import { Skeleton } from "@/components/ui/skeleton";

export default function Carregando() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Carregando configurações" data-carregando>
      <EsqueletoCabecalho descricao />
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-9 w-32 shrink-0 rounded-full" />
        ))}
      </div>
      <div className="flex flex-col gap-4 rounded-xl border p-5">
        <Skeleton className="h-6 w-40" />
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex flex-col gap-1 sm:flex-row sm:gap-4">
            <Skeleton className="h-4 w-32 sm:w-44" />
            <Skeleton className="h-4 w-full max-w-sm" />
          </div>
        ))}
      </div>
    </div>
  );
}

"use client";

import { cn } from "@/lib/utils";
import { useUrlParams } from "@/lib/hooks/use-url-params";

export type AbaSituacao = { valor: string; rotulo: string; chave: string };

const ABAS: readonly AbaSituacao[] = [
  { valor: "", rotulo: "Todos", chave: "total" },
  { valor: "ativo", rotulo: "Ativos", chave: "ativos" },
  { valor: "pendente", rotulo: "Pendentes", chave: "pendentes" },
  { valor: "inativo", rotulo: "Inativos", chave: "inativos" },
] as const;

export function AbasSituacao({
  contagens,
  abas = ABAS,
  parametro = "situacao",
  rotulo = "Situação",
}: {
  contagens: Record<string, number>;
  abas?: readonly AbaSituacao[];
  parametro?: string;
  rotulo?: string;
}) {
  const { params, definir } = useUrlParams();
  const atual = params.get(parametro) ?? "";
  return (
    <div role="tablist" aria-label={rotulo} className="-mx-1 flex gap-2 overflow-x-auto px-1 py-1 [scrollbar-width:none]">
      {abas.map((a) => {
        const ativo = atual === a.valor;
        return (
          <button
            key={a.valor || "todos"}
            role="tab"
            aria-selected={ativo}
            type="button"
            onClick={() => definir({ [parametro]: a.valor })}
            className={cn(
              "inline-flex h-9 shrink-0 items-center gap-2 rounded-full border pr-2 pl-4 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/30",
              ativo ? "border-primary bg-primary text-primary-foreground" : "border-input text-muted-foreground hover:border-primary/60 hover:text-foreground",
            )}
          >
            {a.rotulo}
            <span className={cn("numeros-tabulares rounded-full px-2 py-0.5 text-xs", ativo ? "bg-primary-foreground/20 text-primary-foreground" : "bg-muted")}>
              {contagens[a.chave] ?? 0}
            </span>
          </button>
        );
      })}
    </div>
  );
}

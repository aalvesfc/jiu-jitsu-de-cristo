"use client";

import { useId, useState } from "react";
import { cn } from "@/lib/utils";

export type AbaDistribuicao = { chave: string; rotulo: string; conteudo: React.ReactNode };

/** Abas em pílula, sem mexer na URL: cada aba mostra uma distribuição dos alunos. */
export function AbasDistribuicao({ abas, rotulo }: { abas: AbaDistribuicao[]; rotulo: string }) {
  const [atual, setAtual] = useState(abas[0]?.chave ?? "");
  const id = useId();
  const aba = abas.find((a) => a.chave === atual) ?? abas[0];
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div role="tablist" aria-label={rotulo} className="-mx-1 flex shrink-0 gap-2 overflow-x-auto px-1 py-1 [scrollbar-width:none]">
        {abas.map((a) => {
          const ativo = a.chave === aba?.chave;
          return (
            <button
              key={a.chave}
              id={`${id}-${a.chave}`}
              role="tab"
              type="button"
              aria-selected={ativo}
              aria-controls={`${id}-painel`}
              onClick={() => setAtual(a.chave)}
              className={cn(
                "inline-flex h-8 shrink-0 items-center rounded-full border px-3.5 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/30",
                ativo ? "border-primary bg-primary text-primary-foreground" : "border-input text-muted-foreground hover:border-primary/60 hover:text-foreground",
              )}
            >
              {a.rotulo}
            </button>
          );
        })}
      </div>
      <div
        id={`${id}-painel`}
        role="tabpanel"
        aria-labelledby={aba ? `${id}-${aba.chave}` : undefined}
        className="min-h-0 flex-1 overflow-y-auto pr-1"
      >
        {aba?.conteudo}
      </div>
    </div>
  );
}

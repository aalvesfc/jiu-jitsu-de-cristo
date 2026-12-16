"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

const COLUNAS: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-3",
  4: "grid-cols-2 sm:grid-cols-4",
};

/** Grupo de opções em botões (sim/não, sexo...), acessível como radiogroup. */
export function GrupoOpcoes<T extends string>({
  id,
  valor,
  aoMudar,
  opcoes,
  rotuloAcessivel,
  className,
  invalido,
}: {
  id?: string;
  valor: T | "" | undefined;
  aoMudar: (v: T) => void;
  opcoes: { valor: T; rotulo: string }[];
  rotuloAcessivel: string;
  className?: string;
  invalido?: boolean;
}) {
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const indiceAtual = opcoes.findIndex((o) => o.valor === valor);

  function teclado(e: React.KeyboardEvent, i: number) {
    let proximo = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") proximo = (i + 1) % opcoes.length;
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") proximo = (i - 1 + opcoes.length) % opcoes.length;
    if (proximo >= 0) {
      e.preventDefault();
      aoMudar(opcoes[proximo].valor);
      refs.current[proximo]?.focus();
    }
  }

  return (
    <div
      id={id}
      role="radiogroup"
      aria-label={rotuloAcessivel}
      aria-invalid={invalido || undefined}
      className={cn("grid gap-2", COLUNAS[Math.min(opcoes.length, 4)], className)}
    >
      {opcoes.map((o, i) => {
        const ativo = o.valor === valor;
        return (
          <button
            key={o.valor}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={ativo}
            tabIndex={ativo || (indiceAtual === -1 && i === 0) ? 0 : -1}
            onClick={() => aoMudar(o.valor)}
            onKeyDown={(e) => teclado(e, i)}
            className={cn(
              "h-11 rounded-full border px-4 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/30 md:h-10",
              ativo
                ? "border-primary bg-primary text-primary-foreground"
                : "border-input bg-campo text-foreground hover:bg-accent",
              invalido && !ativo && "border-destructive/60",
            )}
          >
            {o.rotulo}
          </button>
        );
      })}
    </div>
  );
}

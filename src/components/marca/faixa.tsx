import { cn } from "@/lib/utils";

export type FaixaVisual = {
  nome: string;
  cor_principal: string;
  cor_secundaria?: string | null;
  padrao: "solida" | "listra" | "blocos" | string;
  cor_ponteira: string;
};

/**
 * Representação visual da faixa: corpo com cor principal (listra horizontal
 * ou blocos para as combinadas), ponteira e marcações de graus.
 */
export function FaixaBarra({
  faixa,
  graus = 0,
  className,
  altura = 14,
}: {
  faixa: FaixaVisual;
  graus?: number;
  className?: string;
  altura?: number;
}) {
  const sec = faixa.cor_secundaria ?? faixa.cor_principal;
  let fundo = faixa.cor_principal;
  if (faixa.padrao === "listra") {
    fundo = `linear-gradient(to bottom, ${faixa.cor_principal} 0 34%, ${sec} 34% 66%, ${faixa.cor_principal} 66% 100%)`;
  } else if (faixa.padrao === "blocos") {
    fundo = `repeating-linear-gradient(to right, ${faixa.cor_principal} 0 10px, ${sec} 10px 20px)`;
  }
  const clara = ehCorClara(faixa.cor_principal);
  const marcaGrau = ehCorClara(faixa.cor_ponteira) ? "#111111" : "#F4F4F2";
  return (
    <span
      role="img"
      aria-label={`Faixa ${faixa.nome}${graus ? `, ${graus} grau${graus > 1 ? "s" : ""}` : ""}`}
      className={cn(
        "relative inline-flex w-20 shrink-0 overflow-hidden rounded-[3px]",
        clara ? "ring-1 ring-black/15 dark:ring-white/10" : "ring-1 ring-black/10 dark:ring-white/15",
        className,
      )}
      style={{ height: altura }}
    >
      <span className="flex-1" style={{ background: fundo }} />
      <span className="flex w-[34%] items-center justify-evenly px-[3px]" style={{ background: faixa.cor_ponteira }}>
        {Array.from({ length: graus }).map((_, i) => (
          <span key={i} className="h-full w-[3px]" style={{ background: marcaGrau }} />
        ))}
      </span>
      <span className="w-[6%]" style={{ background: fundo }} />
    </span>
  );
}

export function FaixaRotulo({
  faixa,
  graus = 0,
  validada,
  className,
}: {
  faixa: FaixaVisual | null;
  graus?: number;
  validada?: boolean;
  className?: string;
}) {
  if (!faixa) return <span className="text-sm text-muted-foreground">—</span>;
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <FaixaBarra faixa={faixa} graus={graus} />
      <span className="flex flex-col leading-tight">
        <span className="text-sm">{faixa.nome}</span>
        <span className="text-xs text-muted-foreground">
          {graus} grau{graus === 1 ? "" : "s"}
          {validada === false ? " · declarada" : ""}
        </span>
      </span>
    </span>
  );
}

function ehCorClara(hex: string): boolean {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 160;
}

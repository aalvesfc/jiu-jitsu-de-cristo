import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function CartaoIndicador({
  rotulo,
  valor,
  href,
  icone: Icone,
  detalhe,
  destaque,
  acao = "Ver alunos",
  valorTexto,
  className,
}: {
  rotulo: string;
  valor: number;
  href?: string;
  icone?: React.ElementType;
  detalhe?: string;
  destaque?: boolean;
  acao?: string;
  /** Valor já formatado (ex.: dinheiro). */
  valorTexto?: string;
  className?: string;
}) {
  const exibido = valorTexto ?? valor.toLocaleString("pt-BR");
  const conteudo = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="rotulo-secao pt-1 text-[0.7rem] text-muted-foreground">{rotulo}</span>
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-full border border-primary/40 text-primary transition-colors",
            href && "group-hover:border-primary group-hover:bg-primary group-hover:text-primary-foreground",
          )}
          aria-hidden
        >
          {Icone ? <Icone className="size-4" /> : <ArrowUpRight className="size-4" />}
        </span>
      </div>
      <span className={cn("numeros-tabulares titulo-display font-light leading-none", valorTexto ? "text-2xl whitespace-nowrap sm:text-3xl" : "text-4xl")}>{exibido}</span>
      {detalhe && <span className="text-xs text-muted-foreground">{detalhe}</span>}
    </>
  );
  const classes = cn(
    "group flex min-h-28 flex-col gap-3 rounded-2xl border bg-card p-4 transition-colors sm:p-5",
    href && "hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:outline-none",
    destaque && "border-alerta/60 dark:border-alerta/60",
    className,
  );
  return href ? (
    <Link href={href} className={classes} aria-label={`${rotulo}: ${exibido}. ${acao}`}>
      {conteudo}
    </Link>
  ) : (
    <div className={classes}>{conteudo}</div>
  );
}

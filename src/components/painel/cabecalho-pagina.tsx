import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function CabecalhoPagina({
  titulo,
  descricao,
  trilha,
  acoes,
  className,
}: {
  /** Sem título, a página precisa ter o próprio h1. */
  titulo?: React.ReactNode;
  descricao?: React.ReactNode;
  trilha?: { rotulo: string; href?: string }[];
  acoes?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-6 flex flex-col gap-4 sm:mb-8 md:flex-row md:items-end md:justify-between", className)}>
      <div className="flex min-w-0 flex-col gap-1.5">
        {trilha && trilha.length > 0 && (
          <nav aria-label="Trilha de navegação">
            <ol className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
              {trilha.map((t, i) => (
                <li key={t.rotulo} className="flex items-center gap-1">
                  {t.href ? (
                    <Link href={t.href} className="hover:text-foreground hover:underline">
                      {t.rotulo}
                    </Link>
                  ) : (
                    <span aria-current="page">{t.rotulo}</span>
                  )}
                  {i < trilha.length - 1 && <ChevronRight className="size-3" aria-hidden />}
                </li>
              ))}
            </ol>
          </nav>
        )}
        {titulo && <h1 className="titulo-display text-3xl leading-none sm:text-4xl">{titulo}</h1>}
        {descricao && <p className="text-sm text-muted-foreground">{descricao}</p>}
      </div>
      {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
    </div>
  );
}

export function EstadoVazio({
  icone: Icone,
  titulo,
  descricao,
  acao,
  className,
}: {
  icone: React.ElementType;
  titulo: string;
  descricao?: string;
  acao?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-3 px-6 py-14 text-center", className)}>
      <span className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icone className="size-5" aria-hidden />
      </span>
      <div className="flex flex-col gap-1">
        <p className="font-medium">{titulo}</p>
        {descricao && <p className="max-w-sm text-sm text-muted-foreground">{descricao}</p>}
      </div>
      {acao}
    </div>
  );
}

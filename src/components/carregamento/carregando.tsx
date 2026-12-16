import { Logo } from "@/components/marca/marca";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Anel dourado girando: indicador padrão de carregamento do sistema. */
export function Girador({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-6 shrink-0 rounded-full border-2 border-primary/25 border-t-primary motion-safe:animate-spin",
        className,
      )}
    />
  );
}

/** Tela de carregamento com o selo do CJJ, usada nas rotas sem esqueleto próprio. */
export function TelaCarregando({ texto = "Carregando…", cheia = false }: { texto?: string; cheia?: boolean }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      data-carregando
      className={cn("flex flex-col items-center justify-center gap-5 py-16", cheia && "min-h-dvh")}
    >
      <span className="relative flex size-20 items-center justify-center">
        <Girador className="absolute inset-0 size-20 border-[3px]" />
        <Logo tamanho={56} />
      </span>
      <p className="text-sm text-muted-foreground">{texto}</p>
    </div>
  );
}

/** Esqueleto do cabeçalho de página (trilha + título). */
export function EsqueletoCabecalho({ descricao = false }: { descricao?: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="h-3 w-32" />
      <Skeleton className="h-9 w-48" />
      {descricao && <Skeleton className="h-4 w-full max-w-md" />}
    </div>
  );
}

/** Esqueleto das telas de ficha (aluno, professor): cartão do topo, abas e blocos. */
export function EsqueletoFicha({ rotulo }: { rotulo: string }) {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label={rotulo} data-carregando>
      <Skeleton className="h-3 w-48" />
      <div className="flex flex-col gap-5 rounded-2xl border bg-card p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-4 sm:gap-5">
          <Skeleton className="size-20 shrink-0 rounded-full" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-8 w-56 max-w-full" />
            <div className="flex gap-2">
              <Skeleton className="h-6 w-20 rounded-full" />
              <Skeleton className="h-6 w-24 rounded-full" />
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-10 w-28 rounded-full" />
          <Skeleton className="h-10 w-10 rounded-full" />
        </div>
      </div>
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-9 w-28 shrink-0 rounded-full" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Skeleton className="h-64 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    </div>
  );
}

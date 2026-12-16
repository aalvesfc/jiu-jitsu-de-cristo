import Link from "next/link";

/** Barras horizontais em HTML: rótulo e valor sempre em texto (acessível sem cor). */
export function BarrasHorizontais({
  itens,
}: {
  itens: { chave: string; rotulo: React.ReactNode; total: number; href?: string; titulo: string }[];
}) {
  const max = Math.max(1, ...itens.map((i) => i.total));
  return (
    <ul className="flex flex-col gap-3">
      {itens.map((i) => {
        const conteudo = (
          <>
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-2">{i.rotulo}</span>
              <span className="numeros-tabulares font-medium">{i.total}</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-grafico-1" style={{ width: `${(i.total / max) * 100}%` }} />
            </div>
          </>
        );
        return (
          <li key={i.chave} title={`${i.titulo}: ${i.total}`}>
            {i.href ? (
              <Link href={i.href} className="flex flex-col gap-1.5 rounded-md outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring/30">
                {conteudo}
              </Link>
            ) : (
              <div className="flex flex-col gap-1.5">{conteudo}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

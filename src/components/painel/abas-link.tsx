import Link from "next/link";
import { cn } from "@/lib/utils";

/** Abas de navegação por URL (?aba=), em pílulas (padrão do sistema). */
export function AbasLink({ abas, atual, base }: { abas: { id: string; rotulo: string }[]; atual: string; base: string }) {
  return (
    <nav aria-label="Seções" className="-mx-1 mb-6 flex gap-2 overflow-x-auto px-1 py-1 [scrollbar-width:none]">
      {abas.map((a, i) => (
        <Link
          key={a.id}
          href={i === 0 ? base : `${base}?aba=${a.id}`}
          aria-current={atual === a.id ? "page" : undefined}
          scroll={false}
          className={cn(
            "inline-flex h-9 shrink-0 items-center rounded-full border px-4 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/30",
            atual === a.id ? "border-primary bg-primary text-primary-foreground" : "border-input text-muted-foreground hover:border-primary/60 hover:text-foreground",
          )}
        >
          {a.rotulo}
        </Link>
      ))}
    </nav>
  );
}

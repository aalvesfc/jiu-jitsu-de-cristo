import Link from "next/link";
import { Logo } from "@/components/marca/marca";

export default function LayoutAuth({ children }: LayoutProps<"/">) {
  return (
    <div className="grid grid-cols-1 min-h-dvh lg:grid-cols-2">
      <aside className="dark relative hidden flex-col justify-between bg-sidebar p-12 text-sidebar-foreground lg:flex">
        <Link href="/" className="flex items-center gap-3">
          <Logo tamanho={44} />
          <span className="titulo-display text-lg">Jiu-Jitsu de Cristo</span>
        </Link>
        <div className="flex flex-col gap-4">
          <p className="titulo-display text-6xl font-light leading-[1.02]">
            Disciplina.
            <br />
            Excelência.
            <br />
            Organização.
          </p>
          <p className="max-w-sm text-sm text-sidebar-muted">Gestão interna do Jiu-Jitsu de Cristo.</p>
        </div>
        <p className="text-xs text-sidebar-muted/70">Acesso restrito à equipe autorizada.</p>
      </aside>
      <main className="flex items-center justify-center px-5 pt-[calc(2.5rem+env(safe-area-inset-top))] pb-[calc(2.5rem+env(safe-area-inset-bottom))]">
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}

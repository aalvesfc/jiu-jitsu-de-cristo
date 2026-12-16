import Link from "next/link";
import { LogOut } from "lucide-react";
import { Logo } from "@/components/marca/marca";
import { BotaoEnviar } from "@/components/ui/botao-enviar";
import { sair } from "@/modules/auth/acoes";

export const dynamic = "force-dynamic";

export default function LayoutProfessor({ children }: LayoutProps<"/professor">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b bg-sidebar pt-[env(safe-area-inset-top)] text-sidebar-foreground">
        <div className="mx-auto flex h-16 w-full max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/professor" className="flex items-center gap-3" aria-label="Área do professor">
            <Logo tamanho={40} />
            <span className="titulo-display hidden text-base sm:inline">Área do professor</span>
          </Link>
          <form action={sair}>
            <BotaoEnviar variant="ghost" size="sm">
              <LogOut /> Sair
            </BotaoEnviar>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pt-8 pb-[calc(2rem+env(safe-area-inset-bottom))] sm:px-6">{children}</main>
    </div>
  );
}

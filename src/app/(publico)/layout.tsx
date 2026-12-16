import Link from "next/link";
import { Logo } from "@/components/marca/marca";

export default function LayoutPublico({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b bg-background/80 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-16 w-full max-w-3xl items-center gap-3 px-4">
          <Link href="/" className="flex items-center gap-3 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring/30">
            <Logo tamanho={36} />
            <span className="flex flex-col leading-none">
              <span className="titulo-display text-base">CJJ</span>
              <span className="mt-0.5 text-xs font-medium text-muted-foreground">Jiu-Jitsu de Cristo</span>
            </span>
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:py-12">{children}</main>
      <footer className="border-t pt-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-center text-xs text-muted-foreground">
        CJJ | Jiu-Jitsu de Cristo · Seus dados são tratados conforme a LGPD.
      </footer>
    </div>
  );
}

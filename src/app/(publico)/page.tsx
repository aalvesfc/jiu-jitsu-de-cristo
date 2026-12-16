import Link from "next/link";
import { ArrowRight, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/marca/marca";

export default function Inicio() {
  return (
    <div className="flex flex-col items-center gap-10 py-8 text-center sm:py-16">
      <Logo tamanho={120} />
      <div className="flex flex-col gap-3">
        <p className="rotulo-secao text-xs text-muted-foreground">Disciplina · Excelência · Fé</p>
        <h1 className="titulo-display text-5xl font-light leading-[1.02] sm:text-7xl">
          Jiu-Jitsu
          <br />
          de Cristo
        </h1>
        <p className="mx-auto mt-2 max-w-md text-muted-foreground">
          Faça parte da equipe do CJJ. A inscrição é rápida e pode ser feita pelo celular.
        </p>
      </div>
      <div className="flex w-full max-w-sm flex-col gap-3">
        <Button asChild size="lg">
          <Link href="/cadastro">
            Fazer meu cadastro <ArrowRight />
          </Link>
        </Button>
        <Button asChild size="lg" variant="ghost">
          <Link href="/login">
            <LogIn /> Acesso da equipe
          </Link>
        </Button>
      </div>
    </div>
  );
}

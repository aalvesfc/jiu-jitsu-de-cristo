import type { Metadata } from "next";
import { ShieldAlert } from "lucide-react";
import { BotaoEnviar } from "@/components/ui/botao-enviar";
import { sair } from "@/modules/auth/acoes";

export const metadata: Metadata = { title: "Acesso não liberado" };

export default function SemAcesso() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex size-12 items-center justify-center rounded-full bg-alerta-suave text-alerta">
        <ShieldAlert className="size-6" aria-hidden />
      </div>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold">Acesso não liberado</h1>
        <p className="text-sm text-muted-foreground">
          Sua conta não tem acesso ao painel administrativo. Fale com um administrador do CJJ.
        </p>
      </div>
      <form action={sair}>
        <BotaoEnviar variant="outline" className="w-full">
          Sair
        </BotaoEnviar>
      </form>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/marca/marca";
import { carregarCadastroPublico } from "@/modules/cadastro-publico/dados";

export const metadata: Metadata = { title: "Cadastro recebido" };

const PADRAO =
  "Cadastro realizado com sucesso! Sua inscrição foi recebida pela equipe do CJJ — Jiu-Jitsu de Cristo. Em breve, entraremos em contato com você.";

export default async function PaginaSucesso({ searchParams }: PageProps<"/cadastro/sucesso">) {
  const { menor } = await searchParams;
  const dados = await carregarCadastroPublico().catch(() => null);
  const mensagem = dados?.config.mensagemConfirmacao || PADRAO;
  const [titulo, ...resto] = mensagem.split(/(?<=!)\s/);
  return (
    <div className="flex flex-col items-center gap-8 py-6 text-center">
      <Logo tamanho={72} />
      <div className="flex size-16 items-center justify-center rounded-full bg-sucesso-suave text-sucesso">
        <CheckCircle2 className="size-8" aria-hidden />
      </div>
      <div className="flex max-w-md flex-col gap-3">
        <h1 className="text-2xl font-semibold sm:text-3xl">{resto.length ? titulo : "Cadastro realizado com sucesso!"}</h1>
        <p className="text-muted-foreground">{resto.length ? resto.join(" ") : mensagem}</p>
      </div>
      {menor === "1" && (
        <div className="flex max-w-md items-start gap-3 rounded-lg border bg-card p-4 text-left text-sm">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-info" aria-hidden />
          <p>
            Como o aluno é menor de idade, o responsável legal receberá pelo WhatsApp um link para confirmar a
            autorização de participação.
          </p>
        </div>
      )}
      <Button asChild variant="outline">
        <Link href="/">Voltar ao início</Link>
      </Button>
    </div>
  );
}

import type { Metadata } from "next";
import { Lock } from "lucide-react";
import { Logo } from "@/components/marca/marca";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { carregarCadastroPublico } from "@/modules/cadastro-publico/dados";
import { FormularioCadastro } from "@/modules/cadastro-publico/formulario-cadastro";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Cadastro de aluno",
  description: "Faça sua inscrição no CJJ — Jiu-Jitsu de Cristo.",
  openGraph: {
    title: "Cadastro de aluno · CJJ | Jiu-Jitsu de Cristo",
    description: "Faça sua inscrição no CJJ — Jiu-Jitsu de Cristo.",
    locale: "pt_BR",
    type: "website",
  },
};

export default async function PaginaCadastro() {
  const dados = await carregarCadastroPublico();

  const cabecalho = (
    <div className="mb-8 flex flex-col items-center gap-4 text-center">
      <Logo tamanho={88} />
      <div className="flex flex-col gap-2">
        <p className="rotulo-secao text-xs text-muted-foreground">Jiu-Jitsu de Cristo</p>
        <h1 className="titulo-display text-4xl sm:text-5xl">Cadastro de aluno</h1>
        {dados?.config.mensagemBoasVindas && (
          <p className="mx-auto max-w-lg text-sm text-muted-foreground sm:text-base">{dados.config.mensagemBoasVindas}</p>
        )}
      </div>
    </div>
  );

  if (!dados) {
    return (
      <>
        {cabecalho}
        <Alert variant="perigo">
          <Lock />
          <div>
            <AlertTitle>Cadastro indisponível</AlertTitle>
            <AlertDescription>Não foi possível carregar o formulário. Tente novamente mais tarde.</AlertDescription>
          </div>
        </Alert>
      </>
    );
  }

  const { config, referencias } = dados;
  const bloqueado = !config.inscricoesAbertas || config.documentosPendentes.length > 0;

  return (
    <>
      {cabecalho}
      {bloqueado ? (
        <Alert variant="alerta">
          <Lock />
          <div>
            <AlertTitle>{config.inscricoesAbertas ? "Inscrições em preparação" : "Inscrições encerradas"}</AlertTitle>
            <AlertDescription>
              {config.inscricoesAbertas
                ? "O formulário será liberado em breve. Por favor, volte mais tarde."
                : "No momento não estamos recebendo novas inscrições. Fale com a equipe do CJJ."}
            </AlertDescription>
          </div>
        </Alert>
      ) : (
        <FormularioCadastro config={config} referencias={referencias} />
      )}
    </>
  );
}

import type { Metadata } from "next";
import { Lock, ShieldCheck } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { envServidor } from "@/lib/env.server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { hashToken } from "@/lib/seguranca/requisicao";
import { FormularioAutorizacao, type DocAutorizacao } from "@/modules/autorizacao/formulario-autorizacao";

export const metadata: Metadata = { title: "Autorização do responsável", robots: { index: false } };
export const dynamic = "force-dynamic";

type DadosLink = {
  academia: string;
  aluno_nome: string;
  responsavel_nome: string;
  documentos: (DocAutorizacao & { provisorio: boolean })[];
};

type Consulta =
  | { status: "invalido" }
  | { status: "expirado" }
  | ({ status: "pendente" } & DadosLink)
  | ({ status: "confirmada" } & DadosLink)
  | ({ status: "revogada" } & DadosLink);

async function consultar(token: string): Promise<Consulta> {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return { status: "invalido" };
  const { data } = await criarClienteAdmin().rpc("responsavel_consultar_link", { p_token_hash: hashToken(token) });
  return (data as Consulta | null) ?? { status: "invalido" };
}

export default async function PaginaAutorizacao({ params }: PageProps<"/cadastro/autorizacao/[token]">) {
  const { token } = await params;
  const consulta = await consultar(token);

  const aviso = (titulo: string, texto: string) => (
    <Alert variant="alerta">
      <Lock />
      <div>
        <AlertTitle>{titulo}</AlertTitle>
        <AlertDescription>{texto}</AlertDescription>
      </div>
    </Alert>
  );

  let conteudo: React.ReactNode;
  if (consulta.status === "invalido" || consulta.status === "revogada") {
    conteudo = aviso("Link inválido", "Este link não é válido ou foi substituído. Peça um novo link à equipe do CJJ.");
  } else if (consulta.status === "expirado") {
    conteudo = aviso("Link expirado", "Este link expirou. Peça um novo link à equipe do CJJ.");
  } else if (consulta.status === "confirmada") {
    conteudo = (
      <Alert variant="sucesso">
        <ShieldCheck />
        <div>
          <AlertTitle>Autorização já confirmada</AlertTitle>
          <AlertDescription>Nenhuma ação é necessária.</AlertDescription>
        </div>
      </Alert>
    );
  } else if (consulta.documentos.some((d) => d.provisorio) && !envServidor.permitirDocumentosProvisorios) {
    conteudo = aviso("Indisponível no momento", "Os documentos ainda estão em revisão. Tente novamente mais tarde.");
  } else {
    conteudo = (
      <>
        <p className="mb-6 text-sm text-muted-foreground">
          Olá, {consulta.responsavel_nome.split(" ")[0]}. Recebemos a inscrição de <strong className="text-foreground">{consulta.aluno_nome}</strong> no{" "}
          {consulta.academia}. Para concluir, leia e confirme os documentos abaixo.
        </p>
        <FormularioAutorizacao token={token} documentos={consulta.documentos} responsavelNome={consulta.responsavel_nome} />
      </>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <p className="rotulo-secao text-xs text-muted-foreground">Responsável legal</p>
        <h1 className="titulo-display text-3xl sm:text-4xl">Autorização de participação</h1>
      </div>
      <div className="rounded-2xl border bg-card p-5 sm:p-8">{conteudo}</div>
    </div>
  );
}

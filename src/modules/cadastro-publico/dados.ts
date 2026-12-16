import "server-only";
import { env } from "@/lib/env";
import { envServidor } from "@/lib/env.server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import type { DocumentoVigente, FaixaRef, ObjetivoRef, ReferenciasCadastro } from "@/modules/alunos/tipos";

export type ConfigPublica = {
  academiaId: string;
  academiaNome: string;
  inscricoesAbertas: boolean;
  mensagemBoasVindas: string;
  mensagemConfirmacao: string;
  camposOpcionais: { sexo: boolean; cpf: boolean; email: boolean; endereco: boolean; peso_altura: boolean };
  /** Documentos obrigatórios sem versão aprovada (bloqueia o formulário). */
  documentosPendentes: string[];
  usandoProvisorios: boolean;
};

type DocBanco = {
  id: string;
  codigo: string;
  nome: string;
  descricao: string | null;
  obrigatorio: boolean;
  aplica_a: "todos" | "menores";
  aceite_menor_por: "responsavel" | "aluno";
  ordem: number;
  documentos_legais_versoes: {
    versao: number;
    titulo: string;
    conteudo: string;
    status: "rascunho" | "aprovado" | "arquivado";
    provisorio: boolean;
  }[];
};

/**
 * Carrega o necessário para o formulário público. Usa a chave secreta só no
 * servidor e devolve apenas dados de referência (nenhum dado de aluno).
 */
export async function carregarCadastroPublico(): Promise<
  { config: ConfigPublica; referencias: ReferenciasCadastro } | null
> {
  const db = criarClienteAdmin();
  const { data: academia } = await db
    .from("academias")
    .select("id, nome, ativa, configuracoes_academia(inscricoes_abertas, mensagem_boas_vindas, mensagem_confirmacao, campos_opcionais)")
    .eq("slug", env.academiaSlug)
    .maybeSingle();
  if (!academia || !academia.ativa) return null;
  const cfg = Array.isArray(academia.configuracoes_academia)
    ? academia.configuracoes_academia[0]
    : academia.configuracoes_academia;

  const [faixas, objetivos, docs] = await Promise.all([
    db
      .from("faixas")
      .select("id, codigo, nome, categoria, ordem, cor_principal, cor_secundaria, padrao, cor_ponteira, max_graus, ativa")
      .eq("academia_id", academia.id)
      .eq("ativa", true)
      .order("ordem"),
    db.from("objetivos_esportivos").select("id, codigo, nome").eq("academia_id", academia.id).eq("ativo", true).order("ordem"),
    db
      .from("documentos_legais")
      .select("id, codigo, nome, descricao, obrigatorio, aplica_a, aceite_menor_por, ordem, documentos_legais_versoes(versao, titulo, conteudo, status, provisorio)")
      .eq("academia_id", academia.id)
      .eq("ativo", true)
      .order("ordem"),
  ]);

  const permitirProvisorio = envServidor.permitirDocumentosProvisorios;
  const documentos: DocumentoVigente[] = [];
  const pendentes: string[] = [];
  let usandoProvisorios = false;
  for (const d of (docs.data ?? []) as DocBanco[]) {
    const versoes = d.documentos_legais_versoes ?? [];
    const aprovada = versoes.find((v) => v.status === "aprovado");
    const rascunho = versoes.filter((v) => v.status === "rascunho").sort((a, b) => b.versao - a.versao)[0];
    const vigente = aprovada ?? (permitirProvisorio ? rascunho : undefined);
    if (!vigente) {
      if (d.obrigatorio) pendentes.push(d.nome);
      continue;
    }
    if (!aprovada) usandoProvisorios = true;
    documentos.push({
      codigo: d.codigo,
      nome: d.nome,
      descricao: d.descricao,
      obrigatorio: d.obrigatorio,
      aplica_a: d.aplica_a,
      aceite_menor_por: d.aceite_menor_por,
      titulo: vigente.titulo,
      conteudo: vigente.conteudo,
      versao: vigente.versao,
      provisorio: vigente.provisorio,
    });
  }

  const campos = (cfg?.campos_opcionais ?? {}) as Partial<ConfigPublica["camposOpcionais"]>;
  return {
    config: {
      academiaId: academia.id,
      academiaNome: academia.nome,
      inscricoesAbertas: Boolean(cfg?.inscricoes_abertas),
      mensagemBoasVindas: cfg?.mensagem_boas_vindas ?? "",
      mensagemConfirmacao: cfg?.mensagem_confirmacao ?? "",
      camposOpcionais: {
        sexo: campos.sexo !== false,
        cpf: campos.cpf !== false,
        email: campos.email !== false,
        endereco: campos.endereco !== false,
        peso_altura: campos.peso_altura !== false,
      },
      documentosPendentes: pendentes,
      usandoProvisorios,
    },
    referencias: {
      faixas: (faixas.data ?? []) as FaixaRef[],
      objetivos: (objetivos.data ?? []) as ObjetivoRef[],
      documentos,
    },
  };
}

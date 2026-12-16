import "server-only";
import { celulaSegura, gerarCsvTabela, gerarPdfTabela, gerarXlsxTabela, type ColunaExportacao } from "@/lib/exportacao/tabela";
import { formatarDataBr, formatarDataHora } from "@/lib/validacao/idade";
import { formatarTelefone } from "@/lib/validacao/telefone";
import { mascararCpf } from "@/lib/validacao/cpf";
import { CANAIS, ORIGENS, ROTULO_SITUACAO, SEXOS, rotulo, type Situacao } from "./constantes";

export type LinhaExportacao = {
  matricula: string | null;
  nome: string;
  idade: number;
  faixa_nome: string | null;
  graus: number;
  whatsapp_contato: string | null;
  situacao: Situacao;
  criado_em: string;
  // Somente na exportação completa:
  cpf?: string | null;
  email?: string | null;
  data_nascimento?: string;
  sexo?: string | null;
  data_entrada?: string | null;
  canal_cadastro?: string;
  origem_conhecimento?: string | null;
};

type Coluna = ColunaExportacao<LinhaExportacao>;

/** Campos padrão (definidos pela especificação). */
const PADRAO: Coluna[] = [
  { titulo: "Matrícula", largura: 13, valor: (l) => l.matricula ?? "—" },
  { titulo: "Nome", largura: 36, valor: (l) => l.nome },
  { titulo: "Idade", largura: 8, valor: (l) => l.idade },
  { titulo: "Faixa", largura: 22, valor: (l) => l.faixa_nome ?? "—" },
  { titulo: "Graus", largura: 8, valor: (l) => l.graus },
  { titulo: "WhatsApp", largura: 18, valor: (l) => (l.whatsapp_contato ? formatarTelefone(l.whatsapp_contato) : "—") },
  { titulo: "Situação", largura: 13, valor: (l) => ROTULO_SITUACAO[l.situacao] },
  { titulo: "Data de cadastro", largura: 18, valor: (l) => formatarDataHora(l.criado_em) },
];

/** Campos adicionais: exigem alunos.exportar_sensivel e geram auditoria. */
const ADICIONAIS: Coluna[] = [
  { titulo: "CPF", largura: 16, valor: (l) => (l.cpf ? mascararCpf(l.cpf) : "—") },
  { titulo: "Data de nascimento", largura: 14, valor: (l) => formatarDataBr(l.data_nascimento) },
  { titulo: "Sexo", largura: 14, valor: (l) => (l.sexo ? rotulo(SEXOS, l.sexo) : "—") },
  { titulo: "E-mail", largura: 30, valor: (l) => l.email ?? "—" },
  { titulo: "Data de entrada", largura: 14, valor: (l) => formatarDataBr(l.data_entrada) },
  { titulo: "Canal", largura: 18, valor: (l) => (l.canal_cadastro ? rotulo(CANAIS, l.canal_cadastro) : "—") },
  { titulo: "Como conheceu", largura: 20, valor: (l) => (l.origem_conhecimento ? rotulo(ORIGENS, l.origem_conhecimento) : "—") },
];

export const COLUNAS_EXPORTACAO_PADRAO =
  "matricula, nome, idade, faixa_nome, graus, whatsapp_contato, situacao, criado_em";
export const COLUNAS_EXPORTACAO_COMPLETA = `${COLUNAS_EXPORTACAO_PADRAO}, cpf, email, data_nascimento, sexo, data_entrada, canal_cadastro, origem_conhecimento`;

export function colunasExportacao(completo: boolean): Coluna[] {
  return completo ? [...PADRAO, ...ADICIONAIS] : PADRAO;
}

export { celulaSegura };

export function gerarCsv(linhas: LinhaExportacao[], completo: boolean): string {
  return gerarCsvTabela(colunasExportacao(completo), linhas);
}

export async function gerarXlsx(linhas: LinhaExportacao[], completo: boolean, titulo: string): Promise<ArrayBuffer> {
  return gerarXlsxTabela(colunasExportacao(completo), linhas, { titulo, aba: "Alunos" });
}

export function gerarPdf(
  linhas: LinhaExportacao[],
  completo: boolean,
  meta: { academia: string; filtros: string; geradoPor: string },
): ArrayBuffer {
  return gerarPdfTabela(colunasExportacao(completo), linhas, {
    ...meta,
    relatorio: "Relatório de alunos",
    unidade: "aluno(s)",
    compacto: completo,
  });
}

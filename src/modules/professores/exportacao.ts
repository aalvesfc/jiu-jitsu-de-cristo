import "server-only";
import {
  gerarCsvTabela,
  gerarPdfTabela,
  gerarXlsxTabela,
  type ColunaExportacao,
} from "@/lib/exportacao/tabela";
import { formatarDataBr } from "@/lib/validacao/idade";
import { formatarTelefone } from "@/lib/validacao/telefone";
import { ROTULO_SITUACAO_PROFESSOR, TIPOS_VINCULO, type SituacaoProfessor } from "./constantes";

/** Campos padrão da exportação (sem CPF, e-mail ou endereço). */
export const COLUNAS_EXPORTACAO_PROFESSORES =
  "codigo, nome, funcao_nome, faixa_nome, graus, whatsapp, tipo_vinculo, situacao, data_entrada";

export type LinhaExportacaoProfessor = {
  codigo: string;
  nome: string;
  funcao_nome: string;
  faixa_nome: string | null;
  graus: number;
  whatsapp: string;
  tipo_vinculo: string;
  situacao: SituacaoProfessor;
  data_entrada: string | null;
};

const vinculo = (v: string) => TIPOS_VINCULO.find((t) => t.valor === v)?.rotulo ?? v;

export const COLUNAS_PROFESSORES: ColunaExportacao<LinhaExportacaoProfessor>[] = [
  { titulo: "Código", largura: 12, valor: (l) => l.codigo },
  { titulo: "Nome", largura: 36, valor: (l) => l.nome },
  { titulo: "Função técnica", largura: 18, valor: (l) => l.funcao_nome },
  { titulo: "Faixa", largura: 18, valor: (l) => l.faixa_nome ?? "" },
  { titulo: "Graus", largura: 8, valor: (l) => (l.faixa_nome ? l.graus : "") },
  { titulo: "WhatsApp", largura: 18, valor: (l) => formatarTelefone(l.whatsapp) },
  { titulo: "Tipo de vínculo", largura: 20, valor: (l) => vinculo(l.tipo_vinculo) },
  { titulo: "Situação", largura: 12, valor: (l) => ROTULO_SITUACAO_PROFESSOR[l.situacao] ?? l.situacao },
  { titulo: "Data de entrada", largura: 14, valor: (l) => (l.data_entrada ? formatarDataBr(l.data_entrada) : "") },
];

export function gerarCsvProfessores(linhas: LinhaExportacaoProfessor[]) {
  return gerarCsvTabela(COLUNAS_PROFESSORES, linhas);
}

export function gerarXlsxProfessores(linhas: LinhaExportacaoProfessor[]) {
  return gerarXlsxTabela(COLUNAS_PROFESSORES, linhas, { titulo: "Professores — CJJ", aba: "Professores" });
}

export function gerarPdfProfessores(
  linhas: LinhaExportacaoProfessor[],
  meta: { academia: string; filtros: string; geradoPor: string },
) {
  return gerarPdfTabela(COLUNAS_PROFESSORES, linhas, {
    ...meta,
    relatorio: "Relatório de professores",
    unidade: "professor(es)",
  });
}

import type { FaixaVisual } from "@/components/marca/faixa";

export type FaixaRef = FaixaVisual & {
  id: string;
  codigo: string;
  categoria: "adulta" | "infantil";
  ordem: number;
  max_graus: number;
  ativa: boolean;
};

export type ObjetivoRef = { id: string; codigo: string; nome: string };

export type DocumentoVigente = {
  codigo: string;
  nome: string;
  descricao: string | null;
  obrigatorio: boolean;
  aplica_a: "todos" | "menores";
  aceite_menor_por: "responsavel" | "aluno";
  titulo: string;
  conteudo: string;
  versao: number;
  provisorio: boolean;
};

export type ReferenciasCadastro = {
  faixas: FaixaRef[];
  objetivos: ObjetivoRef[];
  documentos: DocumentoVigente[];
};

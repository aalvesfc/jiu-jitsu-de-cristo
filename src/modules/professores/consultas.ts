import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { somenteDigitos } from "@/lib/validacao/cpf";
import { normalizarBusca, POR_PAGINA } from "@/modules/alunos/consultas";
import { ACESSOS, SITUACOES_PROFESSOR, TIPOS_VINCULO, type AcessoStatus, type SituacaoProfessor } from "./constantes";

export type FiltrosProfessores = {
  busca: string;
  situacao: SituacaoProfessor | "";
  funcao: string;
  faixa: string;
  graus: number | null;
  vinculo: string;
  modalidade: string;
  acesso: AcessoStatus | "";
  ordem: keyof typeof COLUNAS_ORDEM;
  direcao: "asc" | "desc";
  pagina: number;
  porPagina: number;
};

const COLUNAS_ORDEM = {
  nome: "nome_normalizado",
  codigo: "codigo",
  funcao: "funcao_ordem",
  faixa: "faixa_ordem",
  entrada: "data_entrada",
  cadastro: "criado_em",
} as const;

type Params = Record<string, string | string[] | undefined>;

function um(p: Params, k: string): string {
  const v = p[k];
  return (Array.isArray(v) ? v[0] : (v ?? "")).trim();
}

const CODIGO = /^[a-z_]{3,40}$/;

/** Lê e valida os filtros da URL (nada da URL chega cru ao banco). */
export function lerFiltrosProfessores(p: Params): FiltrosProfessores {
  const situacao = um(p, "situacao");
  const ordem = um(p, "ordem");
  const acesso = um(p, "acesso");
  const graus = um(p, "graus");
  const porPagina = Number(um(p, "por"));
  const pagina = Number(um(p, "pagina"));
  return {
    busca: um(p, "q").slice(0, 80),
    situacao: (SITUACOES_PROFESSOR as readonly string[]).includes(situacao) ? (situacao as SituacaoProfessor) : "",
    funcao: CODIGO.test(um(p, "funcao")) ? um(p, "funcao") : "",
    faixa: /^[0-9a-f-]{36}$/i.test(um(p, "faixa")) ? um(p, "faixa") : "",
    graus: /^\d{1,2}$/.test(graus) && Number(graus) <= 10 ? Number(graus) : null,
    vinculo: TIPOS_VINCULO.some((t) => t.valor === um(p, "vinculo")) ? um(p, "vinculo") : "",
    modalidade: CODIGO.test(um(p, "modalidade")) ? um(p, "modalidade") : "",
    acesso: ACESSOS.some((a) => a.valor === acesso) ? (acesso as AcessoStatus) : "",
    ordem: ordem in COLUNAS_ORDEM ? (ordem as FiltrosProfessores["ordem"]) : "nome",
    direcao: um(p, "dir") === "desc" ? "desc" : um(p, "dir") === "asc" ? "asc" : ordem === "cadastro" ? "desc" : "asc",
    pagina: Number.isInteger(pagina) && pagina >= 1 && pagina <= 100000 ? pagina : 1,
    porPagina: (POR_PAGINA as readonly number[]).includes(porPagina) ? porPagina : 20,
  };
}

export const COLUNAS_LISTAGEM_PROFESSORES =
  "id, codigo, nome, apelido, idade, whatsapp, email, foto_path, situacao, tipo_vinculo, publico, data_entrada, acesso_status, aluno_id, criado_em, funcao_codigo, funcao_nome, graus, faixa_nome, faixa_cor_principal, faixa_cor_secundaria, faixa_padrao, faixa_cor_ponteira, modalidades";

export type ProfessorListagem = {
  id: string;
  codigo: string;
  nome: string;
  apelido: string | null;
  idade: number;
  whatsapp: string;
  email: string | null;
  foto_path: string | null;
  situacao: SituacaoProfessor;
  tipo_vinculo: string;
  publico: string;
  data_entrada: string | null;
  acesso_status: AcessoStatus;
  aluno_id: string | null;
  criado_em: string;
  funcao_codigo: string;
  funcao_nome: string;
  graus: number;
  faixa_nome: string | null;
  faixa_cor_principal: string | null;
  faixa_cor_secundaria: string | null;
  faixa_padrao: string | null;
  faixa_cor_ponteira: string | null;
  modalidades: string[];
};

/**
 * Consulta da listagem com o RLS do usuário logado. Usada pela página e pela
 * exportação, para que a exportação respeite exatamente os mesmos filtros.
 */
export function consultaProfessores(
  supabase: SupabaseClient,
  academiaId: string,
  f: FiltrosProfessores,
  colunas: string = COLUNAS_LISTAGEM_PROFESSORES,
  contar = true,
) {
  let q = supabase
    .from("professores_listagem")
    .select(colunas, contar ? { count: "exact" } : undefined)
    .eq("academia_id", academiaId);

  if (f.situacao) q = q.eq("situacao", f.situacao);
  else q = q.neq("situacao", "arquivado");

  if (f.busca) {
    const termo = normalizarBusca(f.busca);
    const digitos = somenteDigitos(f.busca);
    const ou: string[] = [];
    if (termo) {
      ou.push(
        `nome_normalizado.ilike.*${termo}*`,
        `apelido_normalizado.ilike.*${termo}*`,
        `email.ilike.*${termo}*`,
        `codigo.ilike.*${termo}*`,
      );
    }
    if (digitos.length >= 3) ou.push(`whatsapp.like.*${digitos}*`, `cpf.like.*${digitos}*`, `codigo.like.*${digitos}*`);
    if (ou.length) q = q.or(ou.join(","));
  }
  if (f.funcao) q = q.eq("funcao_codigo", f.funcao);
  if (f.faixa) q = q.eq("faixa_id", f.faixa);
  if (f.graus !== null) q = q.eq("graus", f.graus);
  if (f.vinculo) q = q.eq("tipo_vinculo", f.vinculo);
  if (f.modalidade) q = q.contains("modalidades", [f.modalidade]);
  if (f.acesso) q = q.eq("acesso_status", f.acesso);

  const coluna = COLUNAS_ORDEM[f.ordem];
  q = q.order(coluna, { ascending: f.direcao === "asc", nullsFirst: false });
  if (coluna !== "nome_normalizado") q = q.order("nome_normalizado", { ascending: true });
  return q;
}

export function filtrosAtivosProfessores(f: FiltrosProfessores): number {
  return [f.funcao, f.faixa, f.graus !== null ? "x" : "", f.vinculo, f.modalidade, f.acesso].filter(Boolean).length;
}

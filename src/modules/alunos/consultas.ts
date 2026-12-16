import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { somenteDigitos } from "@/lib/validacao/cpf";
import { dataAnosAtras, parseDataISO } from "@/lib/validacao/idade";
import { SITUACOES, type Situacao } from "./constantes";

export type FiltrosAlunos = {
  busca: string;
  situacao: Situacao | "";
  faixa: string;
  idadeMin: number | null;
  idadeMax: number | null;
  sexo: string;
  de: string;
  ate: string;
  origem: string;
  canal: string;
  menor: "sim" | "nao" | "";
  ordem: keyof typeof COLUNAS_ORDEM;
  direcao: "asc" | "desc";
  pagina: number;
  porPagina: number;
};

const COLUNAS_ORDEM = {
  cadastro: "criado_em",
  nome: "nome_normalizado",
  matricula: "matricula",
  idade: "data_nascimento",
  situacao: "situacao",
  faixa: "faixa_ordem",
} as const;

export const POR_PAGINA = [20, 50, 100] as const;

type Params = Record<string, string | string[] | undefined>;

function um(p: Params, k: string): string {
  const v = p[k];
  return (Array.isArray(v) ? v[0] : v ?? "").trim();
}

function inteiro(v: string, min: number, max: number): number | null {
  if (!v) return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

/** Lê e valida os filtros da URL (nada da URL chega cru ao banco). */
export function lerFiltros(p: Params): FiltrosAlunos {
  const situacao = um(p, "situacao");
  const ordem = um(p, "ordem");
  const porPagina = Number(um(p, "por"));
  const data = (v: string) => (parseDataISO(v) ? v : "");
  return {
    busca: um(p, "q").slice(0, 80),
    situacao: (SITUACOES as readonly string[]).includes(situacao) ? (situacao as Situacao) : "",
    faixa: /^[0-9a-f-]{36}$/i.test(um(p, "faixa")) ? um(p, "faixa") : "",
    idadeMin: inteiro(um(p, "idade_min"), 0, 120),
    idadeMax: inteiro(um(p, "idade_max"), 0, 120),
    sexo: ["masculino", "feminino", "outro", "nao_informado"].includes(um(p, "sexo")) ? um(p, "sexo") : "",
    de: data(um(p, "de")),
    ate: data(um(p, "ate")),
    origem: /^[a-z_]{3,30}$/.test(um(p, "origem")) ? um(p, "origem") : "",
    canal: ["formulario_publico", "administrativo"].includes(um(p, "canal")) ? um(p, "canal") : "",
    menor: um(p, "menor") === "sim" ? "sim" : um(p, "menor") === "nao" ? "nao" : "",
    ordem: ordem in COLUNAS_ORDEM ? (ordem as FiltrosAlunos["ordem"]) : "cadastro",
    direcao: um(p, "dir") === "asc" ? "asc" : um(p, "dir") === "desc" ? "desc" : ordem && ordem !== "cadastro" ? "asc" : "desc",
    pagina: inteiro(um(p, "pagina"), 1, 100000) ?? 1,
    porPagina: (POR_PAGINA as readonly number[]).includes(porPagina) ? porPagina : 20,
  };
}

export function normalizarBusca(t: string): string {
  return t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[,()*%\\"'.:]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export const COLUNAS_LISTAGEM =
  "id, matricula, nome, data_nascimento, idade, menor_idade, sexo, whatsapp, whatsapp_contato, email, foto_path, situacao, criado_em, canal_cadastro, origem_conhecimento, correcao_solicitada, duplicidade_status, autorizacao_responsavel, faixa_id, graduacao_validada, graus, faixa_nome, faixa_cor_principal, faixa_cor_secundaria, faixa_padrao, faixa_cor_ponteira";

export type AlunoListagem = {
  id: string;
  matricula: string | null;
  nome: string;
  data_nascimento: string;
  idade: number;
  menor_idade: boolean;
  sexo: string | null;
  whatsapp: string | null;
  whatsapp_contato: string | null;
  email: string | null;
  foto_path: string | null;
  situacao: Situacao;
  criado_em: string;
  canal_cadastro: string;
  origem_conhecimento: string | null;
  correcao_solicitada: boolean;
  duplicidade_status: "nenhuma" | "suspeita" | "descartada";
  autorizacao_responsavel: "nao_aplicavel" | "pendente" | "confirmada";
  faixa_id: string | null;
  graduacao_validada: boolean;
  graus: number;
  faixa_nome: string | null;
  faixa_cor_principal: string | null;
  faixa_cor_secundaria: string | null;
  faixa_padrao: string | null;
  faixa_cor_ponteira: string | null;
};

/**
 * Monta a consulta da listagem (RLS do usuário logado). Usada pela página
 * e pela exportação, para que a exportação respeite os mesmos filtros.
 */
export function consultaAlunos(
  supabase: SupabaseClient,
  academiaId: string,
  f: FiltrosAlunos,
  colunas: string = COLUNAS_LISTAGEM,
  contar = true,
) {
  let q = supabase
    .from("alunos_listagem")
    .select(colunas, contar ? { count: "exact" } : undefined)
    .eq("academia_id", academiaId);

  if (f.situacao) q = q.eq("situacao", f.situacao);
  else q = q.neq("situacao", "arquivado");

  if (f.busca) {
    const termo = normalizarBusca(f.busca);
    const digitos = somenteDigitos(f.busca);
    const ou: string[] = [];
    if (termo) {
      ou.push(`nome_normalizado.ilike.*${termo}*`, `email.ilike.*${termo}*`, `matricula.ilike.*${termo}*`);
    }
    if (digitos.length >= 3) ou.push(`whatsapp.like.*${digitos}*`, `cpf.like.*${digitos}*`, `matricula.like.*${digitos}*`);
    if (ou.length) q = q.or(ou.join(","));
  }
  if (f.faixa) q = q.eq("faixa_id", f.faixa);
  if (f.idadeMin !== null) q = q.lte("data_nascimento", dataAnosAtras(f.idadeMin));
  if (f.idadeMax !== null) q = q.gt("data_nascimento", dataAnosAtras(f.idadeMax + 1));
  if (f.menor === "sim") q = q.gt("data_nascimento", dataAnosAtras(18));
  if (f.menor === "nao") q = q.lte("data_nascimento", dataAnosAtras(18));
  if (f.sexo) q = q.eq("sexo", f.sexo);
  if (f.de) q = q.gte("criado_em", `${f.de}T00:00:00-03:00`);
  if (f.ate) q = q.lte("criado_em", `${f.ate}T23:59:59.999-03:00`);
  if (f.origem) q = q.eq("origem_conhecimento", f.origem);
  if (f.canal) q = q.eq("canal_cadastro", f.canal);

  const coluna = COLUNAS_ORDEM[f.ordem];
  // "idade" crescente = nascimento decrescente.
  const asc = f.ordem === "idade" ? f.direcao === "desc" : f.direcao === "asc";
  q = q.order(coluna, { ascending: asc, nullsFirst: false });
  if (coluna !== "criado_em") q = q.order("criado_em", { ascending: false });
  return q;
}

export function filtrosAtivos(f: FiltrosAlunos): number {
  return [f.faixa, f.idadeMin !== null ? "x" : "", f.idadeMax !== null ? "x" : "", f.sexo, f.de, f.ate, f.origem, f.canal, f.menor].filter(Boolean)
    .length;
}

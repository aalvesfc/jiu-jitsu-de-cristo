import type { SupabaseClient } from "@supabase/supabase-js";
import { parseDataISO } from "@/lib/validacao/idade";
import { normalizarBusca, POR_PAGINA } from "@/modules/alunos/consultas";
import type { FormaPagamento, StatusMovimentacao, TipoMovimentacao } from "./constantes";

export type FiltrosFinanceiro = {
  q: string;
  tipo: TipoMovimentacao | "";
  de: string;
  ate: string;
  forma: FormaPagamento | "";
  comprovante: "sim" | "nao" | "";
  canceladas: boolean;
  pagina: number;
  porPagina: number;
};

export type MovimentacaoListagem = {
  id: string;
  tipo: TipoMovimentacao;
  descricao: string;
  nome_pessoa: string | null;
  valor: string | number;
  data_movimentacao: string;
  forma_pagamento: FormaPagamento;
  status: StatusMovimentacao;
  comprovantes: number;
  motivo_cancelamento: string | null;
};

type Params = Record<string, string | string[] | undefined>;
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export function lerFiltrosFinanceiro(params: Params): FiltrosFinanceiro {
  const tipo = um(params.tipo);
  const forma = um(params.forma);
  const comp = um(params.comprovante);
  const data = (v: string) => (parseDataISO(v) ? v : "");
  const pagina = Math.max(1, Math.min(10_000, Number.parseInt(um(params.pagina), 10) || 1));
  const por = Number.parseInt(um(params.por), 10);
  return {
    q: um(params.q).trim().slice(0, 100),
    tipo: tipo === "entrada" || tipo === "saida" ? tipo : "",
    de: data(um(params.de)),
    ate: data(um(params.ate)),
    forma: (["pix", "dinheiro", "transferencia", "cartao", "outros"] as const).includes(forma as FormaPagamento) ? (forma as FormaPagamento) : "",
    comprovante: comp === "sim" || comp === "nao" ? comp : "",
    canceladas: um(params.canceladas) === "1",
    pagina,
    porPagina: (POR_PAGINA as readonly number[]).includes(por) ? por : POR_PAGINA[0],
  };
}

export function filtrosAtivosFinanceiro(f: FiltrosFinanceiro): number {
  return [f.de || f.ate, f.forma, f.comprovante, f.canceladas].filter(Boolean).length;
}

export const COLUNAS_LISTAGEM =
  "id, tipo, descricao, nome_pessoa, valor, data_movimentacao, forma_pagamento, status, comprovantes, motivo_cancelamento";

/** Consulta da listagem (RLS de quem consulta; academia filtrada explicitamente). */
export function consultaFinanceiro(supabase: SupabaseClient, academiaId: string, f: FiltrosFinanceiro, colunas = COLUNAS_LISTAGEM) {
  let q = supabase.from("financeiro_listagem").select(colunas, { count: "exact" }).eq("academia_id", academiaId);
  if (!f.canceladas) q = q.eq("status", "confirmado");
  if (f.tipo) q = q.eq("tipo", f.tipo);
  if (f.forma) q = q.eq("forma_pagamento", f.forma);
  if (f.de) q = q.gte("data_movimentacao", f.de);
  if (f.ate) q = q.lte("data_movimentacao", f.ate);
  if (f.comprovante === "sim") q = q.gt("comprovantes", 0);
  if (f.comprovante === "nao") q = q.eq("comprovantes", 0);
  const termo = normalizarBusca(f.q).replace(/[%_,()*\\]/g, " ").trim();
  if (termo) q = q.or(`nome_normalizado.ilike.*${termo}*,descricao_normalizada.ilike.*${termo}*`);
  return q.order("data_movimentacao", { ascending: false }).order("criado_em", { ascending: false });
}

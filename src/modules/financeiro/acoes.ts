"use server";

import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ErroPermissao, exigirPermissao, type Permissao } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dentroDoLimite, mensagemErroBanco } from "@/lib/seguranca/requisicao";
import { TIPOS_PERMITIDOS, validarArquivo } from "@/lib/seguranca/arquivos";
import { formatarDataBr } from "@/lib/validacao/idade";
import { normalizarBusca } from "@/modules/alunos/consultas";
import { BUCKET_COMPROVANTES, MAX_COMPROVANTES_POR_ENVIO, type FormaPagamento, type StatusMovimentacao, type TipoMovimentacao } from "./constantes";
import { centavosDoBanco, formatarReais } from "./dinheiro";
import { criarSchemaMovimentacao, montarPayloadMovimentacao, type MovimentacaoEntrada } from "./schema";

export type Resultado<T = undefined> = ({ ok: true } & (T extends undefined ? object : { dados: T })) | { ok: false; erro: string };

const uuid = z.uuid();

async function executar<R>(permissao: Permissao, fn: () => Promise<R>): Promise<R | { ok: false; erro: string }> {
  try {
    await exigirPermissao(permissao);
    return await fn();
  } catch (e) {
    if (e instanceof ErroPermissao) return { ok: false, erro: e.message };
    console.error("[financeiro] erro inesperado", e instanceof Error ? e.name : "desconhecido");
    return { ok: false, erro: "Não foi possível concluir a operação." };
  }
}

function revalidar() {
  revalidatePath("/admin/financeiro");
  revalidatePath("/admin");
}

// ---------------------------------------------------------------------------
// Cadastro e edição
// ---------------------------------------------------------------------------

export type RespostaSalvar =
  | { status: "ok"; id: string }
  | { status: "confirmar_duplicidade"; mensagem: string }
  | { status: "confirmar_saldo"; saldo: string };

export async function salvarMovimentacao(
  tipo: TipoMovimentacao,
  movimentacaoId: string | null,
  valores: MovimentacaoEntrada,
  chaveEnvio: string,
  confirmacoes: { duplicidade?: boolean; saldo?: boolean } = {},
): Promise<Resultado<RespostaSalvar>> {
  if (tipo !== "entrada" && tipo !== "saida") return { ok: false, erro: "Tipo inválido." };
  const permissao: Permissao = movimentacaoId ? "financeiro.editar" : tipo === "entrada" ? "financeiro.entradas" : "financeiro.saidas";
  return executar(permissao, async () => {
    const sessao = await exigirPermissao(permissao);
    if (movimentacaoId && !uuid.safeParse(movimentacaoId).success) return { ok: false, erro: "Movimentação inválida." };
    if (!uuid.safeParse(chaveEnvio).success) return { ok: false, erro: "Envio inválido. Feche e abra o formulário." };
    const validado = criarSchemaMovimentacao(tipo).safeParse(valores);
    if (!validado.success) return { ok: false, erro: validado.error.issues[0]?.message ?? "Confira os campos." };

    const supabase = await criarClienteServidor();
    const { data, error } = await supabase.rpc("financeiro_salvar", {
      p_academia_id: sessao.academia.id,
      p_movimentacao_id: movimentacaoId,
      p_dados: montarPayloadMovimentacao(tipo, validado.data, chaveEnvio),
      p_confirmar_duplicidade: Boolean(confirmacoes.duplicidade),
      p_confirmar_saldo: Boolean(confirmacoes.saldo),
    });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    const r = data as { status: string; id?: string; mensagem?: string; saldo?: string | number };
    if (r.status === "confirmar_duplicidade") return { ok: true, dados: { status: "confirmar_duplicidade", mensagem: r.mensagem ?? "" } };
    if (r.status === "confirmar_saldo") {
      return { ok: true, dados: { status: "confirmar_saldo", saldo: formatarReais(centavosDoBanco(r.saldo)) } };
    }
    revalidar();
    return { ok: true, dados: { status: "ok", id: r.id! } };
  });
}

export async function cancelarMovimentacao(movimentacaoId: string, motivo: string): Promise<Resultado> {
  return executar("financeiro.cancelar", async () => {
    if (!uuid.safeParse(movimentacaoId).success) return { ok: false, erro: "Movimentação inválida." };
    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("financeiro_cancelar", {
      p_movimentacao_id: movimentacaoId,
      p_motivo: String(motivo ?? "").slice(0, 500),
    });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    revalidar();
    return { ok: true };
  });
}

/** Nomes já usados em movimentações (sem cadastro de contribuintes). */
export async function sugerirNomes(termo: string, tipo: TipoMovimentacao): Promise<string[]> {
  try {
    const sessao = await exigirPermissao("financeiro.ver");
    const t = normalizarBusca(String(termo ?? "")).replace(/[%_,()*\\]/g, " ").trim().slice(0, 60);
    if (t.length < 2) return [];
    const supabase = await criarClienteServidor();
    const { data } = await supabase
      .from("financeiro_movimentacoes")
      .select("nome_pessoa")
      .eq("academia_id", sessao.academia.id)
      .eq("tipo", tipo === "saida" ? "saida" : "entrada")
      .not("nome_pessoa", "is", null)
      .ilike("nome_normalizado", `%${t}%`)
      .order("criado_em", { ascending: false })
      .limit(40);
    const vistos = new Map<string, string>();
    for (const r of data ?? []) {
      const nome = String(r.nome_pessoa);
      const chave = normalizarBusca(nome);
      if (!vistos.has(chave)) vistos.set(chave, nome);
    }
    return [...vistos.values()].slice(0, 8);
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Detalhes (edição, comprovantes e histórico)
// ---------------------------------------------------------------------------

export type ComprovanteResumo = { id: string; nome: string; tipo: string; tamanho: number; criado_em: string };
export type EventoHistorico = { acao: string; usuario: string; criado_em: string; linhas: string[] };

export type DetalhesMovimentacao = {
  id: string;
  tipo: TipoMovimentacao;
  status: StatusMovimentacao;
  descricao: string;
  nome_pessoa: string | null;
  valor: string;
  data_movimentacao: string;
  forma_pagamento: FormaPagamento;
  observacoes: string | null;
  criado_em: string;
  motivo_cancelamento: string | null;
  cancelado_em: string | null;
  origem: "manual" | "importacao";
  hora_movimentacao: string | null;
  banco_origem: string | null;
  banco_destino: string | null;
  e2e_id: string | null;
  identificador_transacao: string | null;
  comprovantes: ComprovanteResumo[];
  historico: EventoHistorico[];
};

const ROTULOS_CAMPO: Record<string, string> = {
  descricao: "Descrição",
  nome_pessoa: "Nome",
  valor: "Valor",
  data_movimentacao: "Data",
  forma_pagamento: "Forma",
  observacoes: "Observações",
};

function formatarCampo(campo: string, v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (campo === "valor") return formatarReais(centavosDoBanco(v as string));
  if (campo === "data_movimentacao") return formatarDataBr(String(v));
  return String(v);
}

function descreverEvento(acao: string, d: Record<string, unknown>): string[] {
  const anterior = (d.anterior ?? {}) as Record<string, unknown>;
  const atualizado = (d.atualizado ?? {}) as Record<string, unknown>;
  if (acao === "financeiro.movimentacao_editada") {
    const linhas: string[] = [];
    for (const campo of Object.keys(ROTULOS_CAMPO)) {
      if (JSON.stringify(anterior[campo] ?? null) !== JSON.stringify(atualizado[campo] ?? null)) {
        linhas.push(`${ROTULOS_CAMPO[campo]}: ${formatarCampo(campo, anterior[campo])} → ${formatarCampo(campo, atualizado[campo])}`);
      }
    }
    return linhas.length ? linhas : ["Sem alteração de valores."];
  }
  if (acao === "financeiro.movimentacao_cancelada") return [`Motivo: ${String(d.motivo ?? "—")}`];
  if (acao === "financeiro.comprovante_anexado" || acao === "financeiro.comprovante_removido") return [String(d.arquivo ?? "")];
  return [];
}

export async function carregarDetalhes(movimentacaoId: string): Promise<Resultado<DetalhesMovimentacao>> {
  return executar("financeiro.ver", async () => {
    const sessao = await exigirPermissao("financeiro.ver");
    if (!uuid.safeParse(movimentacaoId).success) return { ok: false, erro: "Movimentação inválida." };
    const supabase = await criarClienteServidor();
    const [m, c, h] = await Promise.all([
      supabase
        .from("financeiro_movimentacoes")
        .select("id, tipo, status, descricao, nome_pessoa, valor, data_movimentacao, forma_pagamento, observacoes, criado_em, motivo_cancelamento, cancelado_em, origem, hora_movimentacao, banco_origem, banco_destino, e2e_id, identificador_transacao")
        .eq("id", movimentacaoId)
        .eq("academia_id", sessao.academia.id)
        .maybeSingle(),
      supabase
        .from("financeiro_comprovantes")
        .select("id, nome_arquivo, tipo_arquivo, tamanho_arquivo, criado_em")
        .eq("movimentacao_id", movimentacaoId)
        .is("removido_em", null)
        .order("criado_em"),
      supabase.rpc("financeiro_historico", { p_movimentacao_id: movimentacaoId }),
    ]);
    if (!m.data) return { ok: false, erro: "Movimentação não encontrada." };
    const mov = m.data as Record<string, unknown>;
    return {
      ok: true,
      dados: {
        ...(mov as unknown as Omit<DetalhesMovimentacao, "comprovantes" | "historico" | "valor">),
        valor: String(mov.valor),
        comprovantes: (c.data ?? []).map((x) => ({
          id: x.id as string,
          nome: x.nome_arquivo as string,
          tipo: x.tipo_arquivo as string,
          tamanho: x.tamanho_arquivo as number,
          criado_em: x.criado_em as string,
        })),
        historico: ((h.data ?? []) as { acao: string; detalhes: Record<string, unknown>; usuario: string; criado_em: string }[]).map((e) => ({
          acao: e.acao,
          usuario: e.usuario,
          criado_em: e.criado_em,
          linhas: descreverEvento(e.acao, e.detalhes ?? {}),
        })),
      },
    };
  });
}

// ---------------------------------------------------------------------------
// Comprovantes (bucket privado, URLs temporárias)
// ---------------------------------------------------------------------------

function nomeSeguro(nome: string): string {
  const limpo = nome.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim();
  return (limpo || "comprovante").slice(0, 200);
}

async function enviarUm(
  supabase: Awaited<ReturnType<typeof criarClienteServidor>>,
  academiaId: string,
  movimentacaoId: string,
  arquivo: File,
): Promise<string | null> {
  const caminho = `${academiaId}/${movimentacaoId}/${randomUUID()}.${TIPOS_PERMITIDOS[arquivo.type]}`;
  const up = await supabase.storage.from(BUCKET_COMPROVANTES).upload(caminho, arquivo, { contentType: arquivo.type, upsert: false });
  if (up.error) return "Não foi possível enviar o arquivo.";
  const { error } = await supabase.rpc("financeiro_registrar_comprovante", {
    p_movimentacao_id: movimentacaoId,
    p_nome: nomeSeguro(arquivo.name),
    p_caminho: caminho,
    p_tipo: arquivo.type,
    p_tamanho: arquivo.size,
  });
  if (error) {
    await supabase.storage.from(BUCKET_COMPROVANTES).remove([caminho]);
    return mensagemErroBanco(error);
  }
  return null;
}

/** Recebe um ou mais arquivos no campo "arquivo". */
export async function enviarComprovantes(movimentacaoId: string, formData: FormData): Promise<Resultado<{ enviados: number }>> {
  return executar("financeiro.comprovantes", async () => {
    const sessao = await exigirPermissao("financeiro.comprovantes");
    if (!uuid.safeParse(movimentacaoId).success) return { ok: false, erro: "Movimentação inválida." };
    const entradas = formData.getAll("arquivo");
    if (entradas.length === 0) return { ok: false, erro: "Selecione um arquivo." };
    if (entradas.length > MAX_COMPROVANTES_POR_ENVIO) return { ok: false, erro: `Envie no máximo ${MAX_COMPROVANTES_POR_ENVIO} arquivos por vez.` };
    if (!(await dentroDoLimite(`financeiro-comprovantes:${sessao.usuario.id}`, 60, 3600))) {
      return { ok: false, erro: "Muitos envios em pouco tempo. Tente novamente mais tarde." };
    }
    const arquivos: File[] = [];
    for (const e of entradas) {
      const a = await validarArquivo(e);
      if (typeof a === "string") return { ok: false, erro: e instanceof File ? `${nomeSeguro(e.name)}: ${a}` : a };
      arquivos.push(a);
    }
    const supabase = await criarClienteServidor();
    let enviados = 0;
    for (const a of arquivos) {
      const erro = await enviarUm(supabase, sessao.academia.id, movimentacaoId, a);
      if (erro) {
        if (enviados) revalidar();
        return { ok: false, erro: enviados ? `${enviados} arquivo(s) enviado(s). ${nomeSeguro(a.name)}: ${erro}` : erro };
      }
      enviados++;
    }
    revalidar();
    return { ok: true, dados: { enviados } };
  });
}

export async function removerComprovante(comprovanteId: string): Promise<Resultado> {
  return executar("financeiro.comprovantes", async () => {
    if (!uuid.safeParse(comprovanteId).success) return { ok: false, erro: "Comprovante inválido." };
    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("financeiro_remover_comprovante", { p_comprovante_id: comprovanteId });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    // O arquivo físico é mantido (remoção lógica, preservada para auditoria).
    revalidar();
    return { ok: true };
  });
}

/** Substitui: envia o novo arquivo e só depois retira o antigo. */
export async function substituirComprovante(comprovanteId: string, formData: FormData): Promise<Resultado> {
  return executar("financeiro.comprovantes", async () => {
    const sessao = await exigirPermissao("financeiro.comprovantes");
    if (!uuid.safeParse(comprovanteId).success) return { ok: false, erro: "Comprovante inválido." };
    const arquivo = await validarArquivo(formData.get("arquivo"));
    if (typeof arquivo === "string") return { ok: false, erro: arquivo };
    const supabase = await criarClienteServidor();
    const { data: atual } = await supabase
      .from("financeiro_comprovantes")
      .select("movimentacao_id")
      .eq("id", comprovanteId)
      .eq("academia_id", sessao.academia.id)
      .is("removido_em", null)
      .maybeSingle();
    if (!atual) return { ok: false, erro: "Comprovante não encontrado." };
    const erro = await enviarUm(supabase, sessao.academia.id, atual.movimentacao_id as string, arquivo);
    if (erro) return { ok: false, erro };
    const { error } = await supabase.rpc("financeiro_remover_comprovante", { p_comprovante_id: comprovanteId });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    revalidar();
    return { ok: true };
  });
}

/** URL temporária (5 minutos) para ver ou baixar um comprovante. */
export async function urlComprovante(comprovanteId: string, baixar = false): Promise<Resultado<{ url: string }>> {
  return executar("financeiro.ver", async () => {
    const sessao = await exigirPermissao("financeiro.ver");
    if (!uuid.safeParse(comprovanteId).success) return { ok: false, erro: "Comprovante inválido." };
    const supabase = await criarClienteServidor();
    const { data: c } = await supabase
      .from("financeiro_comprovantes")
      .select("caminho_arquivo, nome_arquivo")
      .eq("id", comprovanteId)
      .eq("academia_id", sessao.academia.id)
      .is("removido_em", null)
      .maybeSingle();
    if (!c) return { ok: false, erro: "Comprovante não encontrado." };
    const { data, error } = await supabase.storage
      .from(BUCKET_COMPROVANTES)
      .createSignedUrl(c.caminho_arquivo as string, 300, baixar ? { download: c.nome_arquivo as string } : undefined);
    if (error || !data) return { ok: false, erro: "Não foi possível abrir o arquivo." };
    return { ok: true, dados: { url: data.signedUrl } };
  });
}

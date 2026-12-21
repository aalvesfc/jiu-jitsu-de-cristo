"use server";

import { revalidatePath } from "next/cache";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { ErroPermissao, exigirPermissao } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dentroDoLimite, mensagemErroBanco } from "@/lib/seguranca/requisicao";
import { TIPOS_HEIC, TIPOS_PERMITIDOS, validarArquivo } from "@/lib/seguranca/arquivos";
import { BUCKET_COMPROVANTES } from "../constantes";
import { ErroLeitura, lerDocumentoFinanceiro, leituraDisponivel } from "./leitor-ia";
import { LIMITE_CONTAS_CJJ, contaParaTela, esquemaContaCjj, primeiroErro, type ContaCjj, type EntradaContaCjj } from "./contas";

type Resultado<T = undefined> = ({ ok: true } & (T extends undefined ? object : { dados: T })) | { ok: false; erro: string };

const uuid = z.uuid();

function falha(e: unknown): { ok: false; erro: string } {
  if (e instanceof ErroPermissao) return { ok: false, erro: e.message };
  console.error("[financeiro/importacao] erro inesperado", e instanceof Error ? e.name : "desconhecido");
  return { ok: false, erro: "Não foi possível concluir a operação." };
}

function revalidar() {
  revalidatePath("/admin/financeiro");
  revalidatePath("/admin");
}

// ---------------------------------------------------------------------------
// Configuração (titular que recebe os recursos do CJJ)
// ---------------------------------------------------------------------------

export type { ContaCjj, EntradaContaCjj };
/** contas: o servidor sempre preenche (só as ativas, mascaradas). */
export type EstadoImportacao = { disponivel: boolean; titulares: string[]; contaExclusiva: boolean; contas: ContaCjj[] };

export async function estadoImportacao(): Promise<Resultado<EstadoImportacao>> {
  try {
    const sessao = await exigirPermissao("financeiro.importar");
    const supabase = await criarClienteServidor();
    const [config, contas] = await Promise.all([
      supabase
        .from("configuracoes_academia")
        .select("financeiro_titulares, financeiro_conta_exclusiva")
        .eq("academia_id", sessao.academia.id)
        .maybeSingle(),
      // Só as ativas. O número inteiro não sai do servidor: contaParaTela mascara.
      supabase
        .from("financeiro_contas")
        .select("id, apelido, banco_nome, banco_codigo, agencia, conta")
        .eq("academia_id", sessao.academia.id)
        .eq("ativa", true)
        .order("criado_em", { ascending: true })
        .limit(LIMITE_CONTAS_CJJ),
    ]);
    const data = config.data;
    return {
      ok: true,
      dados: {
        disponivel: leituraDisponivel(),
        titulares: (data?.financeiro_titulares as string[] | null) ?? [],
        contaExclusiva: (data?.financeiro_conta_exclusiva as boolean | null) ?? true,
        contas: (contas.data ?? []).map(contaParaTela),
      },
    };
  } catch (e) {
    return falha(e);
  }
}

/** Cadastra uma conta do CJJ (banco, agência e conta). Só quem tem financeiro.importar. */
export async function salvarContaCjj(entrada: EntradaContaCjj): Promise<Resultado<{ id: string }>> {
  try {
    const sessao = await exigirPermissao("financeiro.importar");
    const v = esquemaContaCjj.safeParse(entrada);
    if (!v.success) return { ok: false, erro: primeiroErro(v.error) };
    const supabase = await criarClienteServidor();
    // A academia vem da sessão, nunca da tela.
    const { data, error } = await supabase.rpc("financeiro_conta_salvar", {
      p_academia_id: sessao.academia.id,
      p_apelido: v.data.apelido,
      p_banco_nome: v.data.bancoNome,
      p_banco_codigo: v.data.bancoCodigo,
      p_agencia: v.data.agencia,
      p_conta: v.data.conta,
    });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    revalidar();
    return { ok: true, dados: { id: data } };
  } catch (e) {
    return falha(e);
  }
}

/** Desativa (não apaga) uma conta do CJJ: ela deixa de valer para as próximas importações. */
export async function desativarContaCjj(contaId: string): Promise<Resultado> {
  try {
    await exigirPermissao("financeiro.importar");
    if (!uuid.safeParse(contaId).success) return { ok: false, erro: "Conta inválida." };
    const supabase = await criarClienteServidor();
    // O banco confere se a conta é da academia de quem pede (42501 se não for).
    const { error } = await supabase.rpc("financeiro_conta_desativar", { p_conta_id: contaId });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    revalidar();
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

export async function configurarImportacao(titulares: string[], contaExclusiva: boolean): Promise<Resultado> {
  try {
    const sessao = await exigirPermissao("financeiro.importar");
    const lista = (Array.isArray(titulares) ? titulares : []).map((t) => String(t).trim().slice(0, 150)).filter((t) => t.length >= 3);
    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("financeiro_configurar_importacao", {
      p_academia_id: sessao.academia.id,
      p_titulares: lista,
      p_conta_exclusiva: Boolean(contaExclusiva),
    });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

// ---------------------------------------------------------------------------
// Envio: um lote, um documento por chamada (falha de um não para os outros)
// ---------------------------------------------------------------------------

export async function iniciarImportacao(): Promise<Resultado<{ id: string }>> {
  try {
    const sessao = await exigirPermissao("financeiro.importar");
    if (!leituraDisponivel()) return { ok: false, erro: "A leitura automática ainda não foi configurada no servidor." };
    const supabase = await criarClienteServidor();
    const { data, error } = await supabase.rpc("financeiro_importacao_iniciar", { p_academia_id: sessao.academia.id });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    return { ok: true, dados: { id: data as string } };
  } catch (e) {
    return falha(e);
  }
}

export type ResultadoDocumento = {
  nome: string;
  status: "processado" | "duplicado" | "erro";
  tipo_documento: string | null;
  cadastradas: number;
  duplicidades: number;
  pendencias: number;
  ignoradas: number;
  /** Transferências entre duas contas do CJJ: não mudam o saldo (1.2.0). */
  transferencias_internas: number;
  total_entradas: string;
  total_saidas: string;
  mensagem: string | null;
};

const vazio = (nome: string, status: ResultadoDocumento["status"], mensagem: string | null): ResultadoDocumento => ({
  nome,
  status,
  tipo_documento: null,
  cadastradas: 0,
  duplicidades: status === "duplicado" ? 1 : 0,
  pendencias: 0,
  ignoradas: 0,
  transferencias_internas: 0,
  total_entradas: "0.00",
  total_saidas: "0.00",
  mensagem,
});

/** Navegadores no Windows costumam mandar HEIC sem tipo: deduz pela extensão. */
function corrigirTipo(entrada: FormDataEntryValue | null): FormDataEntryValue | null {
  if (!(entrada instanceof File) || entrada.type) return entrada;
  const ext = entrada.name.toLowerCase().split(".").pop() ?? "";
  const tipo = { heic: "image/heic", heif: "image/heif", pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" }[ext];
  return tipo ? new File([entrada], entrada.name, { type: tipo }) : entrada;
}

export async function importarDocumento(importacaoId: string, formData: FormData): Promise<Resultado<ResultadoDocumento>> {
  // Documento registrado como "processando": se algo inesperado acontecer, é marcado
  // como erro para não travar novas tentativas com o mesmo arquivo.
  let pendente: { id: string; supabase: Awaited<ReturnType<typeof criarClienteServidor>> } | null = null;
  try {
    const sessao = await exigirPermissao("financeiro.importar");
    if (!uuid.safeParse(importacaoId).success) return { ok: false, erro: "Importação inválida." };
    const bruto = corrigirTipo(formData.get("arquivo"));
    const nome = (bruto instanceof File ? bruto.name : "arquivo").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").slice(0, 200) || "arquivo";
    if (!(await dentroDoLimite(`financeiro-importar:${sessao.usuario.id}`, 200, 3600))) {
      return { ok: true, dados: vazio(nome, "erro", "Muitos envios em pouco tempo. Tente novamente mais tarde.") };
    }
    const arquivo = await validarArquivo(bruto, false, true);
    if (typeof arquivo === "string") return { ok: true, dados: vazio(nome, "erro", arquivo) };

    const bytes = Buffer.from(await arquivo.arrayBuffer());
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const supabase = await criarClienteServidor();
    const { data: reg, error: erroReg } = await supabase.rpc("financeiro_importacao_documento", {
      p_importacao_id: importacaoId,
      p_nome: nome,
      p_tipo: arquivo.type,
      p_tamanho: arquivo.size,
      p_sha256: sha256,
    });
    if (erroReg) return { ok: true, dados: vazio(nome, "erro", mensagemErroBanco(erroReg)) };
    const doc = reg as { id: string; duplicado: boolean; academia_id: string };
    if (doc.duplicado) {
      // O original pode ainda estar em leitura (envio anterior em andamento ou interrompido).
      const { data: original } = await supabase
        .from("financeiro_importacao_documentos")
        .select("id")
        .eq("academia_id", doc.academia_id)
        .eq("sha256", sha256)
        .eq("status", "processando")
        .limit(1)
        .maybeSingle();
      if (original) {
        return {
          ok: true,
          dados: vazio(nome, "erro", "Este arquivo ainda está sendo lido em um envio anterior. Aguarde alguns minutos e envie de novo se ele não aparecer no histórico."),
        };
      }
      return { ok: true, dados: vazio(nome, "duplicado", "Este arquivo já foi importado antes.") };
    }
    pendente = { id: doc.id, supabase };

    const ext = TIPOS_PERMITIDOS[arquivo.type] ?? TIPOS_HEIC[arquivo.type];
    const caminho = `${doc.academia_id}/importacoes/${importacaoId}/${doc.id}-${randomUUID().slice(0, 8)}.${ext}`;
    const registrarFalha = async (mensagem: string) => {
      await supabase.rpc("financeiro_importacao_falha", { p_documento_id: doc.id, p_mensagem: mensagem });
      return { ok: true as const, dados: vazio(nome, "erro", mensagem) };
    };

    const up = await supabase.storage.from(BUCKET_COMPROVANTES).upload(caminho, bytes, { contentType: arquivo.type, upsert: false });
    if (up.error) return registrarFalha("Não foi possível guardar o arquivo.");

    let leitura;
    try {
      leitura = await lerDocumentoFinanceiro(bytes, arquivo.type);
    } catch (e) {
      await supabase.storage.from(BUCKET_COMPROVANTES).remove([caminho]);
      return registrarFalha(e instanceof ErroLeitura ? e.message : "Não foi possível ler o documento.");
    }

    const { data, error } = await supabase.rpc("financeiro_importacao_processar", {
      p_documento_id: doc.id,
      p_caminho: caminho,
      p_leitura: leitura,
    });
    if (error) {
      await supabase.storage.from(BUCKET_COMPROVANTES).remove([caminho]);
      return registrarFalha(mensagemErroBanco(error));
    }
    const r = data as Omit<ResultadoDocumento, "nome" | "status" | "mensagem" | "transferencias_internas"> & { transferencias_internas?: number };
    return { ok: true, dados: { ...r, transferencias_internas: r.transferencias_internas ?? 0, nome, status: "processado", mensagem: null } };
  } catch (e) {
    // A função do banco só muda documentos ainda "processando"; falha aqui não muda a resposta.
    if (pendente) {
      await Promise.resolve(
        pendente.supabase.rpc("financeiro_importacao_falha", { p_documento_id: pendente.id, p_mensagem: "Falha no processamento." }),
      ).catch(() => undefined);
    }
    return falha(e);
  }
}

export async function concluirImportacao(): Promise<Resultado<{ saldo: string }>> {
  try {
    const sessao = await exigirPermissao("financeiro.importar");
    revalidar();
    const supabase = await criarClienteServidor();
    const { data } = await supabase.rpc("financeiro_resumo", { p_academia_id: sessao.academia.id });
    return { ok: true, dados: { saldo: String((data as { saldo?: string } | null)?.saldo ?? "0.00") } };
  } catch (e) {
    return falha(e);
  }
}

// ---------------------------------------------------------------------------
// Histórico e pendências
// ---------------------------------------------------------------------------

export type DocumentoHistorico = {
  id: string;
  nome: string;
  status: string;
  tipo_documento: string | null;
  mensagem: string | null;
  cadastradas: number;
  duplicidades: number;
  pendencias: number;
  ignoradas: number;
  transferencias_internas: number;
  temArquivo: boolean;
  /**
   * Indício de que o documento pode ser liberado para novo envio (processado,
   * sem lançamento e sem pendência). Quem decide de verdade é o banco
   * (financeiro_documento_liberar).
   */
  podeLiberar: boolean;
};
export type LoteHistorico = { id: string; criado_em: string; responsavel: string; documentos: DocumentoHistorico[] };
export type PendenciaResumo = {
  id: string;
  motivo: string;
  tipo_sugerido: "entrada" | "saida" | null;
  documento: string;
  documento_id: string;
  criado_em: string;
  dados: { valor: string | null; data: string | null; pagador: string | null; recebedor: string | null; forma: string | null; descricao: string | null };
};

export async function historicoImportacoes(): Promise<Resultado<{ lotes: LoteHistorico[]; pendencias: PendenciaResumo[] }>> {
  try {
    const sessao = await exigirPermissao("financeiro.ver");
    const supabase = await criarClienteServidor();
    const [lotes, pend] = await Promise.all([
      supabase
        .from("financeiro_importacoes")
        .select("id, criado_em, criado_por, financeiro_importacao_documentos(id, nome_arquivo, status, tipo_documento, mensagem, cadastradas, duplicidades, pendencias, ignoradas, transferencias_internas, caminho_arquivo, criado_em)")
        .eq("academia_id", sessao.academia.id)
        .order("criado_em", { ascending: false })
        .limit(30),
      supabase
        .from("financeiro_pendencias")
        .select("id, motivo, tipo_sugerido, dados, documento_id, criado_em, financeiro_importacao_documentos(nome_arquivo)")
        .eq("academia_id", sessao.academia.id)
        .eq("status", "aberta")
        .order("criado_em", { ascending: false })
        .limit(200),
    ]);
    const ids = [...new Set((lotes.data ?? []).map((l) => l.criado_por as string | null).filter(Boolean))] as string[];
    const nomes = new Map<string, string>();
    if (ids.length) {
      const { data } = await supabase.from("perfis").select("id, nome").in("id", ids);
      for (const p of data ?? []) nomes.set(p.id as string, (p.nome as string) || "Equipe");
    }
    const um = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);
    const s = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : null);
    return {
      ok: true,
      dados: {
        lotes: (lotes.data ?? [])
          .map((l) => ({
            id: l.id as string,
            criado_em: l.criado_em as string,
            responsavel: nomes.get(l.criado_por as string) ?? "Equipe",
            documentos: ((l.financeiro_importacao_documentos ?? []) as Record<string, unknown>[])
              .sort((a, b) => String(a.criado_em).localeCompare(String(b.criado_em)))
              .map((d) => ({
                id: d.id as string,
                nome: d.nome_arquivo as string,
                status: d.status as string,
                tipo_documento: (d.tipo_documento as string | null) ?? null,
                mensagem: (d.mensagem as string | null) ?? null,
                cadastradas: d.cadastradas as number,
                duplicidades: d.duplicidades as number,
                pendencias: d.pendencias as number,
                ignoradas: d.ignoradas as number,
                transferencias_internas: (d.transferencias_internas as number | null) ?? 0,
                temArquivo: Boolean(d.caminho_arquivo),
                podeLiberar: d.status === "processado" && d.cadastradas === 0 && d.pendencias === 0,
              })),
          }))
          .filter((l) => l.documentos.length > 0),
        pendencias: (pend.data ?? []).map((p) => {
          const d = (p.dados ?? {}) as Record<string, unknown>;
          return {
            id: p.id as string,
            motivo: p.motivo as string,
            tipo_sugerido: (p.tipo_sugerido as "entrada" | "saida" | null) ?? null,
            documento: (um(p.financeiro_importacao_documentos as { nome_arquivo: string } | { nome_arquivo: string }[] | null)?.nome_arquivo) ?? "",
            documento_id: p.documento_id as string,
            criado_em: p.criado_em as string,
            dados: {
              valor: s(d.valor),
              data: s(d.data),
              pagador: s(d.pagador),
              recebedor: s(d.recebedor),
              forma: s(d.forma),
              descricao: s(d.descricao),
            },
          };
        }),
      },
    };
  } catch (e) {
    return falha(e);
  }
}

/** Liga a pendência ao lançamento registrado pela equipe, ou a descarta (movimentacaoId = null). */
export async function resolverPendencia(pendenciaId: string, movimentacaoId: string | null): Promise<Resultado> {
  try {
    await exigirPermissao("financeiro.importar");
    if (!uuid.safeParse(pendenciaId).success || (movimentacaoId && !uuid.safeParse(movimentacaoId).success)) {
      return { ok: false, erro: "Pendência inválida." };
    }
    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("financeiro_pendencia_resolver", { p_pendencia_id: pendenciaId, p_movimentacao_id: movimentacaoId });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    revalidar();
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

/**
 * Libera para novo envio um documento que não gerou lançamento nem pendência
 * (ex.: só linhas ignoradas). O banco confere a regra, a academia e a permissão.
 */
export async function liberarDocumentoParaReenvio(documentoId: string): Promise<Resultado> {
  try {
    await exigirPermissao("financeiro.importar");
    if (!uuid.safeParse(documentoId).success) return { ok: false, erro: "Documento inválido." };
    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("financeiro_documento_liberar", { p_documento_id: documentoId });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    revalidar();
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

/** URL temporária (5 minutos) do documento original importado. */
export async function urlDocumentoImportado(documentoId: string): Promise<Resultado<{ url: string }>> {
  try {
    const sessao = await exigirPermissao("financeiro.ver");
    if (!uuid.safeParse(documentoId).success) return { ok: false, erro: "Documento inválido." };
    const supabase = await criarClienteServidor();
    const { data: d } = await supabase
      .from("financeiro_importacao_documentos")
      .select("caminho_arquivo, nome_arquivo, tipo_arquivo")
      .eq("id", documentoId)
      .eq("academia_id", sessao.academia.id)
      .maybeSingle();
    if (!d?.caminho_arquivo) return { ok: false, erro: "Arquivo não disponível." };
    // HEIC não abre no navegador: baixa.
    const baixar = String(d.tipo_arquivo).startsWith("image/hei") ? { download: d.nome_arquivo as string } : undefined;
    const { data, error } = await supabase.storage.from(BUCKET_COMPROVANTES).createSignedUrl(d.caminho_arquivo as string, 300, baixar);
    if (error || !data) return { ok: false, erro: "Não foi possível abrir o arquivo." };
    return { ok: true, dados: { url: data.signedUrl } };
  } catch (e) {
    return falha(e);
  }
}

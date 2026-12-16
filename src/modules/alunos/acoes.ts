"use server";

import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { env } from "@/lib/env";
import { ErroPermissao, exigirPermissao, tem, type Permissao } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { mensagemErroBanco } from "@/lib/seguranca/requisicao";
import { TIPOS_PERMITIDOS, validarArquivo } from "@/lib/seguranca/arquivos";
import { linkWhatsApp } from "@/lib/validacao/telefone";
import { SITUACOES } from "./constantes";
import { ehUmDe, paraJson } from "@/lib/supabase/tipos";
import { criarSchemaCadastro, montarPayload } from "./schema-cadastro";
import type { DocumentoVigente, FaixaRef } from "./tipos";

export type Resultado<T = undefined> = ({ ok: true } & (T extends undefined ? object : { dados: T })) | { ok: false; erro: string };

const uuid = z.string().uuid();

async function executar<R>(permissao: Permissao, fn: () => Promise<R>): Promise<R | { ok: false; erro: string }> {
  try {
    await exigirPermissao(permissao);
    return await fn();
  } catch (e) {
    if (e instanceof ErroPermissao) return { ok: false, erro: e.message };
    console.error("[alunos] erro inesperado", e instanceof Error ? e.name : "desconhecido");
    return { ok: false, erro: "Não foi possível concluir a operação." };
  }
}

function revalidar(alunoId?: string) {
  revalidatePath("/admin/alunos");
  revalidatePath("/admin");
  if (alunoId) revalidatePath(`/admin/alunos/${alunoId}`);
}

// ---------------------------------------------------------------------------
// Cadastro e edição pela equipe
// ---------------------------------------------------------------------------

const schemaExtras = z.object({
  situacao_inicial: z.enum(["pendente", "ativo"]).default("pendente"),
  observacao_interna: z.string().trim().max(2000).default(""),
  graduacao_validada: z
    .object({ faixa_id: z.string().uuid().or(z.literal("")), graus: z.coerce.number().int().min(0).max(10) })
    .nullable()
    .default(null),
  aceites_presenciais: z
    .object({
      documentos: z.array(z.string().max(40)).max(10),
      aceito_por_nome: z.string().trim().max(150),
      aceito_por_tipo: z.enum(["aluno", "responsavel"]),
      uso_imagem: z.boolean().nullable(),
    })
    .nullable()
    .default(null),
  ignorar_duplicidade: z.boolean().default(false),
});

export async function salvarAluno(
  alunoId: string | null,
  valores: unknown,
  extrasEntrada: unknown,
): Promise<Resultado<{ id: string }>> {
  return executar(alunoId ? "alunos.editar" : "alunos.criar", async () => {
    if (alunoId && !uuid.safeParse(alunoId).success) return { ok: false, erro: "Aluno inválido." };
    const sessao = await exigirPermissao(alunoId ? "alunos.editar" : "alunos.criar");
    const supabase = await criarClienteServidor();
    const [{ data: faixas }, { data: docs }] = await Promise.all([
      supabase.from("faixas").select("id, nome, max_graus").eq("academia_id", sessao.academia.id),
      supabase
        .from("documentos_legais")
        .select("codigo, nome, obrigatorio, aplica_a, aceite_menor_por")
        .eq("academia_id", sessao.academia.id),
    ]);
    const podeSaude = tem(sessao, "alunos.saude.editar");
    const schema = criarSchemaCadastro({
      faixas: (faixas ?? []) as FaixaRef[],
      documentos: (docs ?? []) as DocumentoVigente[],
      modo: "admin",
      incluirSaude: podeSaude,
    });
    const v = schema.safeParse(valores);
    if (!v.success) return { ok: false, erro: v.error.issues[0]?.message ?? "Confira os campos." };
    const extras = schemaExtras.safeParse(extrasEntrada ?? {});
    if (!extras.success) return { ok: false, erro: "Dados complementares inválidos." };

    const payload: Record<string, unknown> = { ...montarPayload(v.data) };
    delete payload.aceites;
    delete payload.uso_imagem;
    delete payload.aceito_por_nome;
    if (!podeSaude) {
      delete payload.saude;
      delete payload.emergencia;
    }
    if (!alunoId) payload.situacao_inicial = extras.data.situacao_inicial;
    if (extras.data.observacao_interna) payload.observacao_interna = extras.data.observacao_interna;
    if (extras.data.graduacao_validada?.faixa_id && tem(sessao, "graduacao.validar")) {
      payload.graduacao_validada = extras.data.graduacao_validada;
    }
    if (extras.data.aceites_presenciais?.documentos.length) payload.aceites_presenciais = extras.data.aceites_presenciais;
    payload.ignorar_duplicidade = extras.data.ignorar_duplicidade;
    const resp = payload.responsavel as { nome: string | null } | undefined;
    if (!resp?.nome) delete payload.responsavel;

    const { data, error } = await supabase.rpc("cadastro_administrativo_salvar", {
      p_academia_id: sessao.academia.id,
      p_aluno_id: alunoId,
      p_dados: paraJson(payload),
    });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    revalidar(data as string);
    return { ok: true, dados: { id: data as string } };
  });
}

// ---------------------------------------------------------------------------
// Situação cadastral e análise
// ---------------------------------------------------------------------------

export async function alterarSituacao(
  alunoId: string,
  situacao: string,
  motivo?: string,
  ignorarDuplicidade = false,
): Promise<Resultado<{ matricula: string | null }>> {
  return executar("alunos.ver", async () => {
    if (!uuid.safeParse(alunoId).success || !ehUmDe(situacao, SITUACOES)) {
      return { ok: false, erro: "Dados inválidos." };
    }
    const supabase = await criarClienteServidor();
    // A permissão exata (aprovar x alterar situação) é validada no banco.
    const { data, error } = await supabase.rpc("aluno_alterar_situacao", {
      p_aluno_id: alunoId,
      p_situacao: situacao,
      p_motivo: motivo?.slice(0, 500),
      p_ignorar_duplicidade: ignorarDuplicidade,
    });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    revalidar(alunoId);
    return { ok: true, dados: { matricula: (data as { matricula: string | null })?.matricula ?? null } };
  });
}

export async function solicitarCorrecao(alunoId: string, motivo: string): Promise<Resultado<{ whatsapp: string | null }>> {
  return executar("alunos.aprovar", async () => {
    if (!uuid.safeParse(alunoId).success) return { ok: false, erro: "Aluno inválido." };
    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("aluno_solicitar_correcao", { p_aluno_id: alunoId, p_motivo: motivo.slice(0, 500) });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    const { data: aluno } = await supabase
      .from("alunos_listagem")
      .select("nome, whatsapp_contato")
      .eq("id", alunoId)
      .maybeSingle();
    revalidar(alunoId);
    const primeiroNome = aluno?.nome?.split(" ")[0] ?? "";
    const mensagem = `Olá, ${primeiroNome}! Aqui é a equipe do CJJ — Jiu-Jitsu de Cristo. Recebemos sua inscrição e precisamos de uma correção: ${motivo.trim()}`;
    return { ok: true, dados: { whatsapp: aluno?.whatsapp_contato ? linkWhatsApp(aluno.whatsapp_contato, mensagem) : null } };
  });
}

export async function concluirCorrecao(alunoId: string): Promise<Resultado> {
  return executar("alunos.editar", async () => {
    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("aluno_concluir_correcao", { p_aluno_id: alunoId });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    revalidar(alunoId);
    return { ok: true };
  });
}

export async function descartarDuplicidade(alunoId: string): Promise<Resultado> {
  return executar("alunos.aprovar", async () => {
    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("aluno_descartar_duplicidade", { p_aluno_id: alunoId });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    revalidar(alunoId);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Responsável legal e autorizações
// ---------------------------------------------------------------------------

export async function gerarLinkResponsavel(
  alunoId: string,
): Promise<Resultado<{ url: string; whatsapp: string | null; expiraEm: string }>> {
  return executar("alunos.editar", async () => {
    const supabase = await criarClienteServidor();
    const { data, error } = await supabase.rpc("responsavel_gerar_link", { p_aluno_id: alunoId });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    const d = data as { token: string; expira_em: string; responsavel_nome: string; responsavel_whatsapp: string | null; aluno_nome: string };
    const url = `${env.siteUrl}/cadastro/autorizacao/${d.token}`;
    const mensagem = `Olá, ${d.responsavel_nome.split(" ")[0]}! Aqui é a equipe do CJJ — Jiu-Jitsu de Cristo. Recebemos a inscrição de ${d.aluno_nome.split(" ")[0]}. Para concluir, confirme a autorização de participação neste link (válido por 7 dias): ${url}`;
    revalidar(alunoId);
    return {
      ok: true,
      dados: { url, expiraEm: d.expira_em, whatsapp: d.responsavel_whatsapp ? linkWhatsApp(d.responsavel_whatsapp, mensagem) : null },
    };
  });
}

const schemaPresencial = z.object({
  documentos: z.array(z.string().max(40)).min(1, "Selecione ao menos um documento.").max(10),
  aceito_por_nome: z.string().trim().min(3, "Informe o nome de quem assinou.").max(150),
  aceito_por_tipo: z.enum(["aluno", "responsavel"]),
  uso_imagem: z.boolean().nullable(),
});

export async function registrarAceitesPresenciais(alunoId: string, entrada: unknown): Promise<Resultado> {
  return executar("alunos.aprovar", async () => {
    const v = schemaPresencial.safeParse(entrada);
    if (!v.success) return { ok: false, erro: v.error.issues[0]?.message ?? "Dados inválidos." };
    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("aluno_registrar_aceites_presenciais", {
      p_aluno_id: alunoId,
      p_documentos: v.data.documentos,
      p_aceito_por_nome: v.data.aceito_por_nome,
      p_aceito_por_tipo: v.data.aceito_por_tipo,
      p_uso_imagem: v.data.uso_imagem,
    });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    revalidar(alunoId);
    return { ok: true };
  });
}

export async function revogarAceite(alunoId: string, aceiteId: string, motivo: string): Promise<Resultado> {
  return executar("alunos.editar", async () => {
    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("aluno_revogar_aceite", { p_aceite_id: aceiteId, p_motivo: motivo.slice(0, 500) });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    revalidar(alunoId);
    return { ok: true };
  });
}

const schemaResponsavel = z.object({
  id: z.string().uuid().optional().or(z.literal("")),
  nome: z.string().trim().min(5, "Informe o nome completo.").max(150),
  cpf: z.string().trim().max(14).default(""),
  whatsapp: z.string().trim().max(20).default(""),
  email: z.string().trim().max(150).default(""),
  parentesco: z.string().trim().max(60).default(""),
  principal: z.boolean().default(true),
});

export async function salvarResponsavel(alunoId: string, entrada: unknown): Promise<Resultado> {
  return executar("alunos.editar", async () => {
    const v = schemaResponsavel.safeParse(entrada);
    if (!v.success) return { ok: false, erro: v.error.issues[0]?.message ?? "Dados inválidos." };
    const { cpfValido, somenteDigitos } = await import("@/lib/validacao/cpf");
    const { normalizarTelefone } = await import("@/lib/validacao/telefone");
    if (v.data.cpf && !cpfValido(v.data.cpf)) return { ok: false, erro: "CPF inválido." };
    if (v.data.whatsapp && !normalizarTelefone(v.data.whatsapp)) return { ok: false, erro: "WhatsApp inválido." };
    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("aluno_salvar_responsavel", {
      p_aluno_id: alunoId,
      p_dados: {
        ...v.data,
        id: v.data.id || null,
        cpf: somenteDigitos(v.data.cpf) || null,
        whatsapp: normalizarTelefone(v.data.whatsapp),
      },
    });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    revalidar(alunoId);
    return { ok: true };
  });
}

export async function vincularResponsavelExistente(
  alunoId: string,
  responsavelId: string,
  parentesco: string,
): Promise<Resultado> {
  return executar("alunos.editar", async () => {
    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("aluno_vincular_responsavel", {
      p_aluno_id: alunoId,
      p_responsavel_id: responsavelId,
      p_parentesco: parentesco.slice(0, 60),
      p_principal: true,
    });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    revalidar(alunoId);
    return { ok: true };
  });
}

export async function buscarResponsaveis(termo: string): Promise<Resultado<{ id: string; nome: string; whatsapp: string | null }[]>> {
  return executar("alunos.editar", async () => {
    const sessao = await exigirPermissao("alunos.editar");
    const t = termo.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[,()*%\\"'.:]/g, " ").trim();
    if (t.length < 3) return { ok: true, dados: [] };
    const supabase = await criarClienteServidor();
    const { data, error } = await supabase
      .from("responsaveis")
      .select("id, nome, whatsapp")
      .eq("academia_id", sessao.academia.id)
      .ilike("nome_normalizado", `%${t}%`)
      .order("nome")
      .limit(8);
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    return { ok: true, dados: data ?? [] };
  });
}

export async function desvincularResponsavel(alunoId: string, responsavelId: string): Promise<Resultado> {
  return executar("alunos.editar", async () => {
    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("aluno_desvincular_responsavel", { p_aluno_id: alunoId, p_responsavel_id: responsavelId });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    revalidar(alunoId);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Observações internas
// ---------------------------------------------------------------------------

export async function adicionarObservacao(alunoId: string, texto: string): Promise<Resultado> {
  return executar("alunos.observacoes", async () => {
    if (!uuid.safeParse(alunoId).success) return { ok: false, erro: "Dados inválidos." };
    const t = texto.trim();
    if (!t || t.length > 2000) return { ok: false, erro: "Escreva a observação (até 2000 caracteres)." };
    const supabase = await criarClienteServidor();
    // Permissão, vínculo com a academia e auditoria são conferidos no banco.
    const { error } = await supabase.rpc("aluno_observacao_adicionar", { p_aluno_id: alunoId, p_texto: t });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    revalidar(alunoId);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Arquivos (Storage privado) e foto
// ---------------------------------------------------------------------------

export async function enviarDocumento(alunoId: string, formData: FormData): Promise<Resultado> {
  return executar("alunos.documentos.enviar", async () => {
    const sessao = await exigirPermissao("alunos.documentos.enviar");
    if (!uuid.safeParse(alunoId).success) return { ok: false, erro: "Aluno inválido." };
    const titulo = String(formData.get("titulo") ?? "").trim().slice(0, 150);
    if (titulo.length < 2) return { ok: false, erro: "Informe um título para o arquivo." };
    const arquivo = await validarArquivo(formData.get("arquivo"));
    if (typeof arquivo === "string") return { ok: false, erro: arquivo };
    const caminho = `${sessao.academia.id}/${alunoId}/${randomUUID()}.${TIPOS_PERMITIDOS[arquivo.type]}`;
    const supabase = await criarClienteServidor();
    const up = await supabase.storage.from("alunos-documentos").upload(caminho, arquivo, { contentType: arquivo.type, upsert: false });
    if (up.error) return { ok: false, erro: "Não foi possível enviar o arquivo." };
    const { error } = await supabase.rpc("aluno_registrar_documento", {
      p_aluno_id: alunoId,
      p_titulo: titulo,
      p_storage_path: caminho,
      p_mime_type: arquivo.type,
      p_tamanho: arquivo.size,
    });
    if (error) {
      await supabase.storage.from("alunos-documentos").remove([caminho]);
      return { ok: false, erro: mensagemErroBanco(error) };
    }
    revalidar(alunoId);
    return { ok: true };
  });
}

export async function removerDocumento(alunoId: string, documentoId: string): Promise<Resultado> {
  return executar("alunos.documentos.enviar", async () => {
    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("aluno_remover_documento", { p_documento_id: documentoId });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    // O arquivo físico é mantido (exclusão lógica); a anonimização LGPD remove de vez.
    revalidar(alunoId);
    return { ok: true };
  });
}

/** URL temporária (5 minutos) para abrir um documento privado. */
export async function urlDocumento(documentoId: string): Promise<Resultado<{ url: string }>> {
  return executar("alunos.documentos.ver", async () => {
    const sessao = await exigirPermissao("alunos.documentos.ver");
    const supabase = await criarClienteServidor();
    const { data: doc } = await supabase
      .from("alunos_documentos")
      .select("storage_path, aluno_id")
      .eq("id", documentoId)
      .is("removido_em", null)
      .maybeSingle();
    if (!doc) return { ok: false, erro: "Arquivo não encontrado." };
    const { data, error } = await supabase.storage.from("alunos-documentos").createSignedUrl(doc.storage_path, 300);
    if (error || !data) return { ok: false, erro: "Não foi possível abrir o arquivo." };
    await supabase.rpc("registrar_auditoria", {
      p_academia_id: sessao.academia.id,
      p_acao: "documento.visualizado",
      p_entidade: "alunos_documentos",
      p_entidade_id: documentoId,
      p_detalhes: { aluno_id: doc.aluno_id },
    });
    return { ok: true, dados: { url: data.signedUrl } };
  });
}

export async function definirFoto(alunoId: string, formData: FormData): Promise<Resultado> {
  return executar("alunos.editar", async () => {
    const sessao = await exigirPermissao("alunos.editar");
    if (!uuid.safeParse(alunoId).success) return { ok: false, erro: "Aluno inválido." };
    const remover = formData.get("remover") === "1";
    const supabase = await criarClienteServidor();
    let caminho: string | null = null;
    if (!remover) {
      const arquivo = await validarArquivo(formData.get("arquivo"), true);
      if (typeof arquivo === "string") return { ok: false, erro: arquivo };
      if (arquivo.size > 3 * 1024 * 1024) return { ok: false, erro: "A foto deve ter no máximo 3 MB." };
      caminho = `${sessao.academia.id}/${alunoId}/foto-${randomUUID()}.${TIPOS_PERMITIDOS[arquivo.type]}`;
      const up = await supabase.storage.from("alunos-documentos").upload(caminho, arquivo, { contentType: arquivo.type });
      if (up.error) return { ok: false, erro: "Não foi possível enviar a foto." };
    }
    const { data: anterior, error } = await supabase.rpc("aluno_definir_foto", { p_aluno_id: alunoId, p_storage_path: caminho });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    if (anterior) await supabase.storage.from("alunos-documentos").remove([anterior as string]);
    revalidar(alunoId);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Saúde (leitura auditada) e LGPD
// ---------------------------------------------------------------------------

export async function registrarAcessoSaude(alunoId: string): Promise<void> {
  try {
    const sessao = await exigirPermissao("alunos.saude.ver");
    const supabase = await criarClienteServidor();
    await supabase.rpc("registrar_auditoria", {
      p_academia_id: sessao.academia.id,
      p_acao: "saude.visualizada",
      p_entidade: "alunos",
      p_entidade_id: alunoId,
      p_detalhes: {},
    });
  } catch {
    // Auditoria não bloqueia a leitura; a permissão é validada pelo RLS.
  }
}

export async function anonimizarAluno(alunoId: string, motivo: string): Promise<Resultado> {
  return executar("lgpd.gerenciar", async () => {
    const supabase = await criarClienteServidor();
    const { data, error } = await supabase.rpc("aluno_anonimizar", { p_aluno_id: alunoId, p_motivo: motivo.slice(0, 500) });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    const arquivos = ((data as string[] | null) ?? []).filter(Boolean);
    if (arquivos.length) {
      // Remoção física com a chave de serviço (os objetos já não têm registro).
      const { criarClienteAdmin } = await import("@/lib/supabase/admin");
      await criarClienteAdmin().storage.from("alunos-documentos").remove(arquivos);
    }
    revalidar(alunoId);
    return { ok: true };
  });
}

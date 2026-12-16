"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { env } from "@/lib/env";
import { ErroPermissao, exigirPermissao, type Permissao } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { paraJson } from "@/lib/supabase/tipos";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { dentroDoLimite, mensagemErroBanco } from "@/lib/seguranca/requisicao";
import { normalizarTelefone, telefoneValido } from "@/lib/validacao/telefone";
import { somenteDigitos } from "@/lib/validacao/cpf";

export type ResultadoConfig = { ok: true; mensagem?: string } | { ok: false; erro: string };

async function executar(permissao: Permissao, fn: (academiaId: string, usuarioId: string) => Promise<ResultadoConfig>) {
  try {
    const sessao = await exigirPermissao(permissao);
    const r = await fn(sessao.academia.id, sessao.usuario.id);
    if (r.ok) revalidatePath("/admin/configuracoes");
    return r;
  } catch (e) {
    if (e instanceof ErroPermissao) return { ok: false as const, erro: e.message };
    console.error("[configuracoes] erro inesperado", e instanceof Error ? e.name : "desconhecido");
    return { ok: false as const, erro: "Não foi possível concluir a operação." };
  }
}

function invalido(r: z.ZodSafeParseError<unknown>): ResultadoConfig {
  return { ok: false, erro: r.error.issues[0]?.message ?? "Dados inválidos." };
}

async function auditar(academiaId: string, acao: string, entidade: string, entidadeId: string | null, detalhes: Record<string, unknown>) {
  const supabase = await criarClienteServidor();
  await supabase.rpc("registrar_auditoria", {
    p_academia_id: academiaId,
    p_acao: acao,
    p_entidade: entidade,
    p_entidade_id: entidadeId,
    p_detalhes: paraJson(detalhes),
  });
}

const textoOpcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use no máximo ${max} caracteres.`)
    .transform((v) => v || null);

// ---------------------------------------------------------------------------
// Dados da academia
// ---------------------------------------------------------------------------

const schemaAcademia = z.object({
  nome: z.string().trim().min(2, "Informe o nome.").max(120),
  nome_abreviado: z.string().trim().min(1, "Informe o nome abreviado.").max(30),
  telefone: z
    .string()
    .trim()
    .refine((v) => !v || telefoneValido(v), "Telefone inválido.")
    .transform((v) => (v ? normalizarTelefone(v) : null)),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .refine((v) => !v || z.email().safeParse(v).success, "E-mail inválido.")
    .transform((v) => v || null),
  cep: z
    .string()
    .trim()
    .transform((v) => somenteDigitos(v))
    .refine((v) => !v || v.length === 8, "CEP inválido.")
    .transform((v) => v || null),
  logradouro: textoOpcional(150),
  numero: textoOpcional(20),
  complemento: textoOpcional(80),
  bairro: textoOpcional(80),
  cidade: textoOpcional(80),
  estado: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => !v || /^[A-Z]{2}$/.test(v), "UF inválida.")
    .transform((v) => v || null),
});

export async function salvarAcademia(entrada: unknown) {
  return executar("configuracoes.gerenciar", async (academiaId) => {
    const v = schemaAcademia.safeParse(entrada);
    if (!v.success) return invalido(v);
    const { nome, nome_abreviado, ...contato } = v.data;
    const supabase = await criarClienteServidor();
    // Academia e contato numa só transação; a auditoria é feita no banco.
    const { error } = await supabase.rpc("configuracoes_salvar_academia", {
      p_academia_id: academiaId,
      p_dados: paraJson({ nome, nome_abreviado, ...contato }),
    });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    revalidatePath("/", "layout");
    return { ok: true, mensagem: "Dados da academia salvos." };
  });
}

// ---------------------------------------------------------------------------
// Formulário público
// ---------------------------------------------------------------------------

const schemaFormulario = z.object({
  inscricoes_abertas: z.boolean(),
  mensagem_boas_vindas: z.string().trim().max(600, "Use no máximo 600 caracteres."),
  mensagem_confirmacao: z.string().trim().min(10, "Escreva a mensagem de confirmação.").max(600),
  campos_opcionais: z.object({
    sexo: z.boolean(),
    cpf: z.boolean(),
    email: z.boolean(),
    endereco: z.boolean(),
    peso_altura: z.boolean(),
  }),
});

export async function salvarFormularioPublico(entrada: unknown) {
  return executar("configuracoes.gerenciar", async (academiaId) => {
    const v = schemaFormulario.safeParse(entrada);
    if (!v.success) return invalido(v);
    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("configuracoes_salvar_formulario", {
      p_academia_id: academiaId,
      p_inscricoes_abertas: v.data.inscricoes_abertas,
      p_mensagem_boas_vindas: v.data.mensagem_boas_vindas,
      p_mensagem_confirmacao: v.data.mensagem_confirmacao,
      p_campos_opcionais: v.data.campos_opcionais,
    });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    revalidatePath("/cadastro");
    return { ok: true, mensagem: "Formulário público atualizado." };
  });
}

// ---------------------------------------------------------------------------
// Faixas
// ---------------------------------------------------------------------------

const schemaFaixa = z.object({
  id: z.uuid(),
  max_graus: z.coerce.number().int("Use um número inteiro.").min(0, "Mínimo 0.").max(10, "Máximo 10."),
  ativa: z.boolean(),
});

export async function salvarFaixa(entrada: unknown) {
  return executar("configuracoes.gerenciar", async () => {
    const v = schemaFaixa.safeParse(entrada);
    if (!v.success) return invalido(v);
    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("faixa_salvar", {
      p_faixa_id: v.data.id,
      p_max_graus: v.data.max_graus,
      p_ativa: v.data.ativa,
    });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    revalidatePath("/cadastro");
    return { ok: true, mensagem: "Faixa atualizada." };
  });
}

// ---------------------------------------------------------------------------
// Documentos legais (versões)
// ---------------------------------------------------------------------------

const schemaVersao = z.object({
  titulo: z.string().trim().min(3, "Informe o título.").max(200),
  conteudo: z.string().trim().min(10, "Escreva o texto do documento.").max(50000),
});

export async function criarVersaoDocumento(documentoId: string, entrada: unknown) {
  return executar("documentos_legais.gerenciar", async () => {
    if (!z.uuid().safeParse(documentoId).success) return { ok: false, erro: "Documento inválido." };
    const v = schemaVersao.safeParse(entrada);
    if (!v.success) return invalido(v);
    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("documento_nova_versao", {
      p_documento_id: documentoId,
      p_titulo: v.data.titulo,
      p_conteudo: v.data.conteudo,
    });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    return { ok: true, mensagem: "Rascunho criado. Ele só vale depois de aprovado." };
  });
}

export async function editarRascunho(versaoId: string, entrada: unknown) {
  return executar("documentos_legais.gerenciar", async () => {
    if (!z.uuid().safeParse(versaoId).success) return { ok: false, erro: "Versão inválida." };
    const v = schemaVersao.safeParse(entrada);
    if (!v.success) return invalido(v);
    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("documento_editar_rascunho", {
      p_versao_id: versaoId,
      p_titulo: v.data.titulo,
      p_conteudo: v.data.conteudo,
    });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    return { ok: true, mensagem: "Rascunho salvo." };
  });
}

export async function aprovarVersaoDocumento(versaoId: string) {
  return executar("documentos_legais.aprovar", async () => {
    if (!z.uuid().safeParse(versaoId).success) return { ok: false, erro: "Versão inválida." };
    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("documento_aprovar_versao", { p_versao_id: versaoId });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    revalidatePath("/cadastro");
    return { ok: true, mensagem: "Versão aprovada. Os próximos aceites usarão este texto." };
  });
}

// ---------------------------------------------------------------------------
// Usuários e acessos
// ---------------------------------------------------------------------------

const codigo = z.string().regex(/^[a-z_.]{3,60}$/);
const schemaAcesso = z.object({
  funcoes: z.array(codigo).max(10),
  extras: z.array(codigo).max(40),
  revogadas: z.array(codigo).max(40),
  ativo: z.boolean(),
});

export async function definirAcessoUsuario(usuarioId: string, entrada: unknown) {
  return executar("usuarios.gerenciar", async (academiaId) => {
    if (!z.uuid().safeParse(usuarioId).success) return { ok: false, erro: "Usuário inválido." };
    const v = schemaAcesso.safeParse(entrada);
    if (!v.success) return invalido(v);
    if (v.data.ativo && v.data.funcoes.length === 0) return { ok: false, erro: "Escolha ao menos uma função." };
    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("usuario_definir_acesso", {
      p_academia_id: academiaId,
      p_usuario_id: usuarioId,
      p_funcoes: v.data.funcoes,
      p_extras: v.data.extras,
      p_revogadas: v.data.revogadas,
      p_ativo: v.data.ativo,
    });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    return { ok: true, mensagem: v.data.ativo ? "Acesso atualizado." : "Acesso desativado." };
  });
}

const schemaConvite = z.object({
  nome: z.string().trim().min(3, "Informe o nome completo.").max(120),
  email: z.email("E-mail inválido.").trim().toLowerCase(),
  funcoes: z.array(codigo).min(1, "Escolha ao menos uma função.").max(10),
});

/**
 * Convida um novo membro da equipe. Não existe cadastro público de equipe:
 * a conta só nasce por convite de quem tem usuarios.gerenciar.
 */
export async function convidarUsuario(entrada: unknown) {
  return executar("usuarios.gerenciar", async (academiaId, usuarioId) => {
    const v = schemaConvite.safeParse(entrada);
    if (!v.success) return invalido(v);
    if (!(await dentroDoLimite(`convite:${usuarioId}`, 20, 3600))) {
      return { ok: false, erro: "Muitos convites em pouco tempo. Aguarde alguns minutos." };
    }
    const admin = criarClienteAdmin();
    const convite = await admin.auth.admin.inviteUserByEmail(v.data.email, {
      data: { nome: v.data.nome },
      redirectTo: `${env.siteUrl}/auth/confirmar`,
    });
    let novoId = convite.data.user?.id ?? null;
    if (convite.error) {
      // Conta já existente: apenas concede o acesso nesta academia.
      if (convite.error.status === 422 || /already|registered|exists/i.test(convite.error.message)) {
        const { data: perfil } = await admin.from("perfis").select("id").eq("email", v.data.email).maybeSingle();
        novoId = perfil?.id ?? null;
      }
      if (!novoId) {
        console.error("[convite] falha no Auth", convite.error.status);
        return { ok: false, erro: "Não foi possível enviar o convite. Verifique o e-mail e o envio de e-mails do Supabase." };
      }
    } else if (novoId) {
      await admin.from("perfis").update({ nome: v.data.nome }).eq("id", novoId);
    }
    if (!novoId) return { ok: false, erro: "Não foi possível enviar o convite." };

    // A concessão do acesso é feita com a sessão de quem convida (o banco valida de novo).
    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("usuario_definir_acesso", {
      p_academia_id: academiaId,
      p_usuario_id: novoId,
      p_funcoes: v.data.funcoes,
      p_extras: [],
      p_revogadas: [],
      p_ativo: true,
    });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    await auditar(academiaId, "usuario.convidado", "perfis", novoId, { funcoes: v.data.funcoes });
    return {
      ok: true,
      mensagem: convite.error ? "Este e-mail já tinha conta: o acesso foi concedido." : "Convite enviado por e-mail.",
    };
  });
}

export async function reenviarConvite(usuarioId: string) {
  return executar("usuarios.gerenciar", async (academiaId, quem) => {
    if (!z.uuid().safeParse(usuarioId).success) return { ok: false, erro: "Usuário inválido." };
    if (!(await dentroDoLimite(`convite:${quem}`, 20, 3600))) {
      return { ok: false, erro: "Muitos convites em pouco tempo. Aguarde alguns minutos." };
    }
    const supabase = await criarClienteServidor();
    // Só reenvia para quem é da equipe desta academia (RLS de perfis do gestor).
    const { data: perfil } = await supabase.from("perfis").select("id, email").eq("id", usuarioId).maybeSingle();
    if (!perfil?.email) return { ok: false, erro: "Usuário não encontrado." };
    const admin = criarClienteAdmin();
    const { data: u } = await admin.auth.admin.getUserById(usuarioId);
    if (u.user?.last_sign_in_at) return { ok: false, erro: "Este usuário já acessou o sistema. Use a recuperação de senha." };
    const r = await admin.auth.admin.inviteUserByEmail(perfil.email, { redirectTo: `${env.siteUrl}/auth/confirmar` });
    if (r.error) {
      return { ok: false, erro: "Não foi possível reenviar agora. Tente novamente em alguns minutos." };
    }
    await auditar(academiaId, "usuario.convite_reenviado", "perfis", usuarioId, {});
    return { ok: true, mensagem: "Convite reenviado." };
  });
}

"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { env } from "@/lib/env";
import { ErroPermissao, exigirPermissao, exigirSessao } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dentroDoLimite, mensagemErroBanco } from "@/lib/seguranca/requisicao";
import { normalizarTelefone, telefoneValido } from "@/lib/validacao/telefone";
import { senhaForte } from "@/modules/auth/senha";

type Resultado = { ok: true; mensagem?: string } | { ok: false; erro: string };

const schemaPerfil = z.object({
  nome: z.string().trim().min(3, "Informe seu nome completo.").max(120),
  telefone: z
    .string()
    .trim()
    .refine((v) => !v || telefoneValido(v), "Telefone inválido.")
    .transform((v) => (v ? normalizarTelefone(v) : null)),
});

export async function salvarMeuPerfil(entrada: unknown): Promise<Resultado> {
  try {
    const sessao = await exigirPermissao("painel.acessar");
    const v = schemaPerfil.safeParse(entrada);
    if (!v.success) return { ok: false, erro: v.error.issues[0]?.message ?? "Dados inválidos." };
    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("perfil_atualizar_proprio", {
      p_academia_id: sessao.academia.id,
      p_nome: v.data.nome,
      p_telefone: v.data.telefone ?? "",
    });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    revalidatePath("/admin", "layout");
    return { ok: true, mensagem: "Perfil atualizado." };
  } catch (e) {
    if (e instanceof ErroPermissao) return { ok: false, erro: e.message };
    return { ok: false, erro: "Não foi possível salvar." };
  }
}

const schemaTroca = z
  .object({ atual: z.string().min(1, "Informe a senha atual.").max(200), senha: senhaForte, confirmacao: z.string() })
  .refine((d) => d.senha === d.confirmacao, { path: ["confirmacao"], message: "As senhas não conferem." })
  .refine((d) => d.senha !== d.atual, { path: ["senha"], message: "A nova senha deve ser diferente da atual." });

export async function alterarMinhaSenha(entrada: unknown): Promise<Resultado> {
  try {
    // Professor sem acesso ao painel também troca a própria senha.
    const sessao = await exigirSessao();
    const v = schemaTroca.safeParse(entrada);
    if (!v.success) return { ok: false, erro: v.error.issues[0]?.message ?? "Senha inválida." };
    if (!(await dentroDoLimite(`trocar_senha:${sessao.usuario.id}`, 5, 900))) {
      return { ok: false, erro: "Muitas tentativas. Aguarde alguns minutos." };
    }
    // Confere a senha atual num cliente isolado (não mexe nos cookies da sessão).
    const conferencia = createClient(env.supabaseUrl, env.supabasePublishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error: erroAtual } = await conferencia.auth.signInWithPassword({
      email: sessao.usuario.email,
      password: v.data.atual,
    });
    if (erroAtual) return { ok: false, erro: "Senha atual incorreta." };
    await conferencia.auth.signOut({ scope: "local" });

    const supabase = await criarClienteServidor();
    const { error } = await supabase.auth.updateUser({ password: v.data.senha });
    if (error) return { ok: false, erro: "Não foi possível alterar a senha." };
    await supabase.rpc("registrar_auditoria", {
      p_academia_id: sessao.academia.id,
      p_acao: "usuario.senha_alterada",
      p_entidade: "perfis",
      p_entidade_id: sessao.usuario.id,
      p_detalhes: {},
    });
    return { ok: true, mensagem: "Senha alterada." };
  } catch (e) {
    if (e instanceof ErroPermissao) return { ok: false, erro: e.message };
    return { ok: false, erro: "Não foi possível alterar a senha." };
  }
}

"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { env } from "@/lib/env";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dadosRequisicao, dentroDoLimite } from "@/lib/seguranca/requisicao";
import { schemaSenha } from "./senha";
import { sessaoVeioDoLink } from "./sessao-do-link";

type Resultado = { ok: true; mensagem?: string } | { ok: false; erro: string };

const schemaLogin = z.object({
  email: z.string().trim().toLowerCase().email("Informe um e-mail válido."),
  senha: z.string().min(1, "Informe a senha.").max(200),
  proximo: z.string().optional(),
});

/** Só aceita redirecionamento interno para o painel (evita open redirect). */
function destinoSeguro(proximo: string | undefined): string {
  if (proximo && proximo.startsWith("/admin") && !proximo.startsWith("//")) return proximo;
  return "/admin";
}

export async function entrar(entrada: unknown): Promise<Resultado> {
  const v = schemaLogin.safeParse(entrada);
  if (!v.success) return { ok: false, erro: v.error.issues[0]?.message ?? "Dados inválidos." };
  const { ipHash } = await dadosRequisicao();
  if (!(await dentroDoLimite(`login:ip:${ipHash}`, 20, 900))) {
    return { ok: false, erro: "Muitas tentativas. Aguarde alguns minutos e tente novamente." };
  }
  const supabase = await criarClienteServidor();
  const { error } = await supabase.auth.signInWithPassword({ email: v.data.email, password: v.data.senha });
  if (error) return { ok: false, erro: "E-mail ou senha incorretos." };
  redirect(destinoSeguro(v.data.proximo));
}

export async function solicitarRecuperacao(entrada: unknown): Promise<Resultado> {
  const v = z.object({ email: z.string().trim().toLowerCase().email("Informe um e-mail válido.") }).safeParse(entrada);
  if (!v.success) return { ok: false, erro: v.error.issues[0]?.message ?? "E-mail inválido." };
  const { ipHash } = await dadosRequisicao();
  if (!(await dentroDoLimite(`recuperar:ip:${ipHash}`, 5, 3600))) {
    return { ok: false, erro: "Muitas solicitações. Aguarde e tente novamente." };
  }
  const supabase = await criarClienteServidor();
  await supabase.auth.resetPasswordForEmail(v.data.email, {
    redirectTo: `${env.siteUrl}/auth/confirmar?proximo=/redefinir-senha`,
  });
  // Mesma resposta exista ou não a conta (não revela e-mails cadastrados).
  return { ok: true, mensagem: "Se o e-mail estiver cadastrado, você receberá um link para criar uma nova senha." };
}

export async function redefinirSenha(entrada: unknown): Promise<Resultado> {
  const v = schemaSenha.safeParse(entrada);
  if (!v.success) return { ok: false, erro: v.error.issues[0]?.message ?? "Senha inválida." };
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getUser();
  if (!data.user || !(await sessaoVeioDoLink(supabase))) {
    return { ok: false, erro: "Link expirado. Solicite a recuperação novamente." };
  }
  const { error } = await supabase.auth.updateUser({ password: v.data.senha });
  if (error) {
    return {
      ok: false,
      erro: error.code === "same_password" ? "A nova senha deve ser diferente da atual." : "Não foi possível alterar a senha.",
    };
  }
  return { ok: true, mensagem: "Senha alterada com sucesso." };
}

export async function sair() {
  const supabase = await criarClienteServidor();
  await supabase.auth.signOut();
  redirect("/login");
}

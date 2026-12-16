import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { env } from "@/lib/env";
import { criarClienteServidor } from "@/lib/supabase/server";

export type Permissao =
  | "painel.acessar"
  | "alunos.ver"
  | "alunos.criar"
  | "alunos.editar"
  | "alunos.aprovar"
  | "alunos.situacao"
  | "alunos.observacoes"
  | "alunos.saude.ver"
  | "alunos.saude.editar"
  | "alunos.documentos.ver"
  | "alunos.documentos.enviar"
  | "alunos.exportar"
  | "alunos.exportar_sensivel"
  | "graduacao.validar"
  | "documentos_legais.gerenciar"
  | "documentos_legais.aprovar"
  | "configuracoes.gerenciar"
  | "usuarios.gerenciar"
  | "lgpd.gerenciar"
  | "auditoria.ver"
  | "professores.ver"
  | "professores.criar"
  | "professores.editar"
  | "professores.situacao"
  | "professores.arquivar"
  | "professores.documentos"
  | "professores.convidar"
  | "professores.acessos"
  | "professores.exportar"
  | "portal_professor.acessar"
  | "financeiro.ver"
  | "financeiro.entradas"
  | "financeiro.saidas"
  | "financeiro.editar"
  | "financeiro.cancelar"
  | "financeiro.comprovantes"
  | "financeiro.relatorio"
  | "financeiro.importar";

export type Sessao = {
  usuario: { id: string; email: string; nome: string };
  academia: { id: string; slug: string; nome: string; nomeAbreviado: string };
  permissoes: Permissao[];
};

/**
 * Sessão do painel: usuário autenticado (validado no servidor do Auth),
 * academia em que tem função ativa e permissões efetivas calculadas no banco.
 */
export const obterSessao = cache(async (): Promise<Sessao | null> => {
  const supabase = await criarClienteServidor();
  // Em paralelo para economizar uma ida e volta até o banco (~200 ms do Brasil
  // a Oregon). O banco valida o token por conta própria e nada é devolvido
  // antes de o Auth confirmar o usuário.
  const [{ data: auth }, { data: academias }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.rpc("minhas_academias"),
  ]);
  if (!auth.user) return null;

  const lista = (academias ?? []) as { academia_id: string; slug: string; nome: string; nome_abreviado: string }[];
  const academia = lista.find((a) => a.slug === env.academiaSlug) ?? lista[0];
  if (!academia) return null;

  const [{ data: permissoes }, { data: perfil }] = await Promise.all([
    supabase.rpc("minhas_permissoes", { p_academia_id: academia.academia_id }),
    supabase.from("perfis").select("nome, ativo").eq("id", auth.user.id).maybeSingle(),
  ]);
  if (!perfil?.ativo) return null;

  return {
    usuario: { id: auth.user.id, email: auth.user.email ?? "", nome: perfil.nome || auth.user.email || "" },
    academia: {
      id: academia.academia_id,
      slug: academia.slug,
      nome: academia.nome,
      nomeAbreviado: academia.nome_abreviado,
    },
    permissoes: ((permissoes ?? []) as string[]) as Permissao[],
  };
});

export function tem(sessao: Sessao, permissao: Permissao): boolean {
  return sessao.permissoes.includes(permissao);
}

/** Exige sessão válida com acesso ao painel; caso contrário, sai para o login. */
export async function exigirPainel(): Promise<Sessao> {
  const sessao = await obterSessao();
  // O proxy já garante login em /admin: sem sessão aqui = conta sem academia/ativa.
  if (!sessao) redirect("/sem-acesso");
  if (!tem(sessao, "painel.acessar")) {
    // Professor sem acesso administrativo vai para a própria área.
    redirect(tem(sessao, "portal_professor.acessar") ? "/professor" : "/sem-acesso");
  }
  return sessao;
}

/** Para Server Actions: valida a permissão no servidor (o banco valida de novo). */
export async function exigirPermissao(permissao: Permissao): Promise<Sessao> {
  const sessao = await obterSessao();
  if (!sessao || !tem(sessao, "painel.acessar") || !tem(sessao, permissao)) {
    throw new ErroPermissao();
  }
  return sessao;
}

/** Para ações da própria conta (ex.: trocar a senha): basta estar logado com papel ativo. */
export async function exigirSessao(): Promise<Sessao> {
  const sessao = await obterSessao();
  if (!sessao) throw new ErroPermissao();
  return sessao;
}

export class ErroPermissao extends Error {
  constructor() {
    super("Você não tem permissão para esta ação.");
  }
}

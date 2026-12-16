import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { envServidor } from "@/lib/env.server";
import { criarClienteAdmin } from "@/lib/supabase/admin";

/** Hash com sal (não guardamos IP em texto puro). */
export function hashComSal(valor: string): string {
  return createHash("sha256").update(`${envServidor.hashSalt}:${valor}`).digest("hex");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function dadosRequisicao() {
  const h = await headers();
  const ip =
    h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "desconhecido";
  return {
    ipHash: hashComSal(ip),
    userAgent: (h.get("user-agent") ?? "").slice(0, 300),
  };
}

/**
 * Rate limit em janela fixa no banco (funciona em ambiente serverless).
 * Retorna true quando a requisição pode seguir.
 */
export async function dentroDoLimite(chave: string, maximo: number, janelaSegundos: number): Promise<boolean> {
  const { data, error } = await criarClienteAdmin().rpc("consumir_limite", {
    p_chave: chave,
    p_maximo: maximo,
    p_janela_segundos: janelaSegundos,
  });
  if (error) {
    console.error("[rate-limit] falha ao consultar limite", error.code);
    return false;
  }
  return data === true;
}

/** Mensagem segura para o usuário a partir de um erro do Postgres/PostgREST. */
export function mensagemErroBanco(erro: { code?: string; message?: string } | null | undefined): string {
  if (!erro) return "Não foi possível concluir a operação.";
  // P0001 = mensagens de regra de negócio escritas em português nas funções.
  if (erro.code === "P0001" && erro.message) return erro.message;
  if (erro.code === "42501") return "Você não tem permissão para esta ação.";
  if (erro.code === "23505") return "Registro duplicado.";
  if (erro.code === "23514") return "Algum dado informado é inválido. Confira os campos.";
  return "Não foi possível concluir a operação. Tente novamente.";
}

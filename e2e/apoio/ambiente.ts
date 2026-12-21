import fs from "node:fs";
import path from "node:path";
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";

config({ path: ".env.teste.local", quiet: true });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+/.test(url)) {
  throw new Error(`E2E só roda no Supabase local (URL atual: ${url || "vazia"}).`);
}

export const MAILPIT = "http://127.0.0.1:57324";
export const ARQUIVO_ESTADO = path.join("e2e", ".estado.json");

export type Estado = { adminEmail: string; adminSenha: string; adminId: string };

export function servico() {
  return createClient(url, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function lerEstado(): Estado {
  return JSON.parse(fs.readFileSync(ARQUIVO_ESTADO, "utf8")) as Estado;
}

/**
 * A suíte faz mais de 20 logins do mesmo IP em 15 minutos (limite do app).
 * Antes de cada login, zera só o contador de login do banco LOCAL; a trava
 * continua valendo no app e é testada na integração.
 */
export async function zerarLimiteLogin() {
  await servico().from("limites_requisicoes").delete().like("chave", "login:*");
}

/**
 * Desativa todas as contas do CJJ da academia (como a função do app faz: a
 * tabela exige `desativado_em` quando `ativa` é falso, senão a atualização é
 * recusada). Falha alto se o banco recusar, para o teste não seguir com sujeira.
 */
export async function desativarContasDaAcademia(academiaId: string) {
  const { error } = await servico()
    .from("financeiro_contas")
    .update({ ativa: false, desativado_em: new Date().toISOString() })
    .eq("academia_id", academiaId)
    .eq("ativa", true);
  if (error) throw new Error(`Não consegui desativar as contas de teste: ${error.message}`);
}

import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/tipos";
import { env } from "@/lib/env";
import { envServidor } from "@/lib/env.server";

/**
 * Cliente com a chave secreta (ignora RLS). Uso restrito ao servidor e a
 * operações que não têm usuário logado (formulário público, link do
 * responsável) ou que exigem a API de administração do Auth (convites).
 * Sempre validar permissão ANTES de usar em ações do painel.
 */
export function criarClienteAdmin() {
  return createClient<Database>(env.supabaseUrl, envServidor.supabaseSecretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

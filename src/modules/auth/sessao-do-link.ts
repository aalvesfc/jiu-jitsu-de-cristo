import "server-only";
import type { criarClienteServidor } from "@/lib/supabase/server";

/**
 * Métodos de entrada que vêm de um link enviado por e-mail. Conferido no
 * Supabase local: link de convite e de recuperação via token_hash chegam como
 * "otp"; pelo fluxo PKCE podem chegar como "recovery"/"invite". Entrar com
 * senha chega como "password" e NÃO passa. O app não usa login por magic link.
 */
const METODOS_DO_LINK = new Set(["otp", "recovery", "invite", "magiclink"]);

/** Quanto tempo depois de abrir o link a pessoa ainda pode definir a senha. */
export const VALIDADE_DO_LINK_SEGUNDOS = 15 * 60;

type Amr = { method?: string; timestamp?: number };

/**
 * Regra pura: a sessão veio de um link de recuperação ou de convite aberto há
 * pouco tempo? O `amr` (authentication methods reference) faz parte do token
 * assinado pelo Supabase, então não pode ser forjado no navegador.
 */
export function amrVeioDoLink(amr: unknown, agoraSegundos: number): boolean {
  if (!Array.isArray(amr)) return false;
  return amr.some((item: Amr) => {
    if (!item || typeof item.method !== "string" || typeof item.timestamp !== "number") return false;
    const idade = agoraSegundos - item.timestamp;
    // Tolera até 60 s de diferença de relógio entre o Supabase e a Vercel.
    return METODOS_DO_LINK.has(item.method) && idade >= -60 && idade <= VALIDADE_DO_LINK_SEGUNDOS;
  });
}

/**
 * Só quem abriu o link do e-mail pode definir a senha sem informar a atual.
 * Uma sessão comum (entrou com senha) não passa: evita que alguém num
 * computador com a sessão aberta troque a senha e tome a conta.
 */
export async function sessaoVeioDoLink(supabase: Awaited<ReturnType<typeof criarClienteServidor>>): Promise<boolean> {
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data) return false;
  return amrVeioDoLink(data.claims.amr, Math.floor(Date.now() / 1000));
}

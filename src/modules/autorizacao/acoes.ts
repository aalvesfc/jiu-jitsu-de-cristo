"use server";

import { z } from "zod";
import { envServidor } from "@/lib/env.server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { cpfValido } from "@/lib/validacao/cpf";
import { dadosRequisicao, dentroDoLimite, hashToken, mensagemErroBanco } from "@/lib/seguranca/requisicao";

const schema = z.object({
  token: z.string().min(20).max(100),
  nome: z.string().trim().min(5, "Informe seu nome completo.").max(150),
  cpf: z.string().refine(cpfValido, "CPF inválido."),
  aceites: z.array(z.string().max(40)).max(10),
  uso_imagem: z.boolean(),
});

export async function confirmarAutorizacao(entrada: unknown): Promise<{ ok: true } | { ok: false; erro: string }> {
  const v = schema.safeParse(entrada);
  if (!v.success) return { ok: false, erro: v.error.issues[0]?.message ?? "Dados inválidos." };
  const { ipHash, userAgent } = await dadosRequisicao();
  if (!(await dentroDoLimite(`autorizacao:ip:${ipHash}`, 10, 3600))) {
    return { ok: false, erro: "Muitas tentativas. Aguarde alguns minutos." };
  }
  const { error } = await criarClienteAdmin().rpc("responsavel_confirmar_link", {
    p_token_hash: hashToken(v.data.token),
    p_nome: v.data.nome,
    p_cpf: v.data.cpf,
    p_aceites: v.data.aceites,
    p_uso_imagem: v.data.uso_imagem,
    p_permitir_provisorio: envServidor.permitirDocumentosProvisorios,
    p_ip_hash: ipHash,
    p_user_agent: userAgent,
  });
  if (error) return { ok: false, erro: mensagemErroBanco(error) };
  return { ok: true };
}

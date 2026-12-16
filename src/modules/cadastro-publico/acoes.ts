"use server";

import { env } from "@/lib/env";
import { envServidor } from "@/lib/env.server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { dadosRequisicao, dentroDoLimite, mensagemErroBanco } from "@/lib/seguranca/requisicao";
import { criarSchemaCadastro, montarPayload } from "@/modules/alunos/schema-cadastro";
import { carregarCadastroPublico } from "./dados";

export type ResultadoCadastro =
  | { ok: true; menor: boolean }
  | { ok: false; erro: string; campos?: Record<string, string> };

const TEMPO_MINIMO_MS = 4000;

/**
 * Recebe o cadastro público. Validação completa no servidor (o cliente não é
 * confiável), proteção contra spam (honeypot, tempo mínimo e rate limit por
 * IP) e gravação transacional por uma função do banco com campos permitidos.
 */
export async function enviarCadastroPublico(
  dados: unknown,
  meta: { iniciadoEm: number; site: string },
): Promise<ResultadoCadastro> {
  // Honeypot preenchido: responde como sucesso sem gravar nada.
  if (meta?.site) return { ok: true, menor: false };
  if (!meta?.iniciadoEm || Date.now() - meta.iniciadoEm < TEMPO_MINIMO_MS) {
    return { ok: false, erro: "Envio muito rápido. Confira os dados e tente novamente." };
  }

  const { ipHash, userAgent } = await dadosRequisicao();
  const [porIp, global] = await Promise.all([
    dentroDoLimite(`cadastro:ip:${ipHash}`, 30, 3600),
    dentroDoLimite("cadastro:global", 300, 3600),
  ]);
  if (!porIp || !global) {
    return { ok: false, erro: "Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente." };
  }

  const carregado = await carregarCadastroPublico();
  if (!carregado) return { ok: false, erro: "Cadastro indisponível no momento." };
  const { config, referencias } = carregado;
  if (!config.inscricoesAbertas) return { ok: false, erro: "As inscrições estão encerradas no momento." };
  if (config.documentosPendentes.length) {
    return { ok: false, erro: "Cadastro temporariamente indisponível. Tente novamente mais tarde." };
  }

  const schema = criarSchemaCadastro({ faixas: referencias.faixas, documentos: referencias.documentos, modo: "publico" });
  const validado = schema.safeParse(dados);
  if (!validado.success) {
    const campos: Record<string, string> = {};
    for (const issue of validado.error.issues) {
      const chave = issue.path.join(".");
      if (!campos[chave]) campos[chave] = issue.message;
    }
    return { ok: false, erro: "Confira os campos destacados.", campos };
  }

  const payload = montarPayload(validado.data);
  const { data, error } = await criarClienteAdmin().rpc("cadastro_publico_registrar", {
    p_academia_slug: env.academiaSlug,
    p_dados: payload,
    p_permitir_provisorio: envServidor.permitirDocumentosProvisorios,
    p_ip_hash: ipHash,
    p_user_agent: userAgent,
  });
  if (error) {
    if (error.code !== "P0001") console.error("[cadastro-publico] erro ao gravar", error.code);
    return { ok: false, erro: mensagemErroBanco(error) };
  }
  const resultado = data as { menor: boolean };
  return { ok: true, menor: Boolean(resultado?.menor) };
}

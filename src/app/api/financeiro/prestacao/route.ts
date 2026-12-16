import type { NextRequest } from "next/server";
import { obterSessao, tem } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dentroDoLimite, mensagemErroBanco } from "@/lib/seguranca/requisicao";
import { hojeISO, parseDataISO } from "@/lib/validacao/idade";
import { gerarPrestacaoContas, type DadosRelatorio } from "@/modules/financeiro/relatorio";

export const dynamic = "force-dynamic";

function erro(status: number, mensagem: string) {
  return new Response(mensagem, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}

export async function GET(request: NextRequest) {
  const sessao = await obterSessao();
  if (!sessao || !tem(sessao, "painel.acessar")) return erro(401, "Sessão expirada. Entre novamente.");
  if (!tem(sessao, "financeiro.relatorio")) return erro(403, "Você não tem permissão para gerar a prestação de contas.");

  const p = request.nextUrl.searchParams;
  const hoje = hojeISO();
  const todo = p.get("todo") === "1";
  const de = todo ? null : p.get("de");
  const ate = todo ? hoje : p.get("ate");
  if (!todo && (!de || !parseDataISO(de))) return erro(400, "Informe a data inicial.");
  if (!ate || !parseDataISO(ate)) return erro(400, "Informe a data final.");
  if (de && de > ate) return erro(400, "A data inicial deve ser anterior à final.");
  const incluirNomes = p.get("nomes") === "1";

  if (!(await dentroDoLimite(`prestacao:${sessao.usuario.id}`, 30, 3600))) {
    return erro(429, "Muitos relatórios em pouco tempo. Aguarde alguns minutos.");
  }

  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("financeiro_relatorio", {
    p_academia_id: sessao.academia.id,
    p_de: de,
    p_ate: ate,
    p_incluir_nomes: incluirNomes,
  });
  if (error || !data) return erro(error?.code === "42501" ? 403 : 400, mensagemErroBanco(error));

  const pdf = await gerarPrestacaoContas(data as DadosRelatorio, { de, ate, incluirNomes });
  const nome = `prestacao-de-contas-${de ?? "inicio"}-a-${ate}.pdf`;
  return new Response(pdf, {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${nome}"`,
      "cache-control": "no-store",
    },
  });
}

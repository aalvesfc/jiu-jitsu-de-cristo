import type { NextRequest } from "next/server";
import { obterSessao, tem } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dentroDoLimite } from "@/lib/seguranca/requisicao";
import { hojeISO } from "@/lib/validacao/idade";
import { consultaProfessores, lerFiltrosProfessores, type FiltrosProfessores } from "@/modules/professores/consultas";
import { ACESSOS, ROTULO_SITUACAO_PROFESSOR, TIPOS_VINCULO } from "@/modules/professores/constantes";
import {
  COLUNAS_EXPORTACAO_PROFESSORES,
  gerarCsvProfessores,
  gerarPdfProfessores,
  gerarXlsxProfessores,
  type LinhaExportacaoProfessor,
} from "@/modules/professores/exportacao";

export const dynamic = "force-dynamic";

const LIMITE_LINHAS = 5000;
const LOTE = 1000;

function erro(status: number, mensagem: string) {
  return new Response(mensagem, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}

function descreverFiltros(f: FiltrosProfessores, nomes: { faixa: string | null; funcao: string | null; modalidade: string | null }): string {
  const partes: string[] = [];
  partes.push(f.situacao ? `situação ${ROTULO_SITUACAO_PROFESSOR[f.situacao]}` : "todas as situações (exceto arquivados)");
  if (f.busca) partes.push(`busca "${f.busca}"`);
  if (nomes.funcao) partes.push(`função ${nomes.funcao}`);
  if (nomes.faixa) partes.push(`faixa ${nomes.faixa}`);
  if (f.graus !== null) partes.push(`${f.graus} grau(s)`);
  if (f.vinculo) partes.push(`vínculo ${TIPOS_VINCULO.find((t) => t.valor === f.vinculo)?.rotulo ?? f.vinculo}`);
  if (nomes.modalidade) partes.push(`modalidade ${nomes.modalidade}`);
  if (f.acesso) partes.push(`acesso ${ACESSOS.find((a) => a.valor === f.acesso)?.rotulo ?? f.acesso}`);
  return partes.join(" · ");
}

export async function GET(request: NextRequest) {
  const sessao = await obterSessao();
  if (!sessao || !tem(sessao, "painel.acessar")) return erro(401, "Sessão expirada. Entre novamente.");
  if (!tem(sessao, "professores.exportar")) return erro(403, "Você não tem permissão para exportar.");

  const url = request.nextUrl;
  const formato = url.searchParams.get("formato");
  if (formato !== "xlsx" && formato !== "csv" && formato !== "pdf") return erro(400, "Formato inválido.");
  if (!(await dentroDoLimite(`exportar:${sessao.usuario.id}`, 30, 3600))) {
    return erro(429, "Muitas exportações em pouco tempo. Aguarde alguns minutos.");
  }

  const filtros = lerFiltrosProfessores(Object.fromEntries(url.searchParams.entries()));
  const supabase = await criarClienteServidor();

  const linhas: LinhaExportacaoProfessor[] = [];
  for (let inicio = 0; inicio < LIMITE_LINHAS; inicio += LOTE) {
    const { data, error } = await consultaProfessores(supabase, sessao.academia.id, filtros, COLUNAS_EXPORTACAO_PROFESSORES, false).range(
      inicio,
      inicio + LOTE - 1,
    );
    if (error) {
      console.error("[exportar professores] falha na consulta", error.code);
      return erro(500, "Não foi possível gerar a exportação.");
    }
    const lote = (data ?? []) as unknown as LinhaExportacaoProfessor[];
    linhas.push(...lote);
    if (lote.length < LOTE) break;
  }

  const [faixa, funcao, modalidade] = await Promise.all([
    filtros.faixa ? supabase.from("faixas").select("nome").eq("id", filtros.faixa).maybeSingle() : Promise.resolve(null),
    filtros.funcao
      ? supabase.from("funcoes_tecnicas").select("nome").eq("academia_id", sessao.academia.id).eq("codigo", filtros.funcao).maybeSingle()
      : Promise.resolve(null),
    filtros.modalidade
      ? supabase.from("modalidades").select("nome").eq("academia_id", sessao.academia.id).eq("codigo", filtros.modalidade).maybeSingle()
      : Promise.resolve(null),
  ]);
  const descricao = descreverFiltros(filtros, {
    faixa: faixa?.data?.nome ?? null,
    funcao: funcao?.data?.nome ?? null,
    modalidade: modalidade?.data?.nome ?? null,
  });

  // Auditoria (sem os dados exportados e sem números da busca, que podem ser CPF ou telefone).
  await supabase.rpc("registrar_auditoria", {
    p_academia_id: sessao.academia.id,
    p_acao: "professores.exportacao",
    p_entidade: "professores",
    p_entidade_id: null,
    p_detalhes: { formato, total: linhas.length, filtros: descricao.replace(/[\d.\-]{5,}/g, "•••"), campos: "padrao" },
  });

  const nome = `professores-cjj-${hojeISO()}`;
  const comuns = { "cache-control": "no-store, private", "x-content-type-options": "nosniff" };
  if (formato === "csv") {
    return new Response(gerarCsvProfessores(linhas), {
      headers: { ...comuns, "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${nome}.csv"` },
    });
  }
  if (formato === "xlsx") {
    const buf = await gerarXlsxProfessores(linhas);
    return new Response(buf, {
      headers: {
        ...comuns,
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": `attachment; filename="${nome}.xlsx"`,
      },
    });
  }
  const pdf = gerarPdfProfessores(linhas, { academia: sessao.academia.nome, filtros: descricao, geradoPor: sessao.usuario.nome });
  return new Response(pdf, {
    headers: { ...comuns, "content-type": "application/pdf", "content-disposition": `attachment; filename="${nome}.pdf"` },
  });
}

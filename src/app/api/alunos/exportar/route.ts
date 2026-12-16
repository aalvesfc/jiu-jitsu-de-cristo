import type { NextRequest } from "next/server";
import { obterSessao, tem } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dentroDoLimite } from "@/lib/seguranca/requisicao";
import { hojeISO } from "@/lib/validacao/idade";
import { consultaAlunos, lerFiltros, type FiltrosAlunos } from "@/modules/alunos/consultas";
import { ROTULO_SITUACAO } from "@/modules/alunos/constantes";
import {
  COLUNAS_EXPORTACAO_COMPLETA,
  COLUNAS_EXPORTACAO_PADRAO,
  gerarCsv,
  gerarPdf,
  gerarXlsx,
  type LinhaExportacao,
} from "@/modules/alunos/exportacao";

export const dynamic = "force-dynamic";

const LIMITE_LINHAS = 10000;
const LOTE = 1000;

function erro(status: number, mensagem: string) {
  return new Response(mensagem, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}

function descreverFiltros(f: FiltrosAlunos, faixaNome: string | null): string {
  const partes: string[] = [];
  partes.push(f.situacao ? `situação ${ROTULO_SITUACAO[f.situacao]}` : "todas as situações (exceto arquivados)");
  if (f.busca) partes.push(`busca "${f.busca}"`);
  if (faixaNome) partes.push(`faixa ${faixaNome}`);
  if (f.idadeMin !== null) partes.push(`idade mín. ${f.idadeMin}`);
  if (f.idadeMax !== null) partes.push(`idade máx. ${f.idadeMax}`);
  if (f.menor) partes.push(f.menor === "sim" ? "menores de idade" : "maiores de idade");
  if (f.sexo) partes.push(`sexo ${f.sexo}`);
  if (f.de) partes.push(`desde ${f.de.split("-").reverse().join("/")}`);
  if (f.ate) partes.push(`até ${f.ate.split("-").reverse().join("/")}`);
  if (f.origem) partes.push(`origem ${f.origem}`);
  if (f.canal) partes.push(`canal ${f.canal}`);
  return partes.join(" · ");
}

export async function GET(request: NextRequest) {
  const sessao = await obterSessao();
  if (!sessao || !tem(sessao, "painel.acessar")) return erro(401, "Sessão expirada. Entre novamente.");
  if (!tem(sessao, "alunos.exportar")) return erro(403, "Você não tem permissão para exportar.");

  const url = request.nextUrl;
  const formato = url.searchParams.get("formato");
  if (formato !== "xlsx" && formato !== "csv" && formato !== "pdf") return erro(400, "Formato inválido.");
  const completo = url.searchParams.get("campos") === "completo";
  if (completo && !tem(sessao, "alunos.exportar_sensivel")) {
    return erro(403, "Você não tem permissão para exportar campos adicionais.");
  }
  if (!(await dentroDoLimite(`exportar:${sessao.usuario.id}`, 30, 3600))) {
    return erro(429, "Muitas exportações em pouco tempo. Aguarde alguns minutos.");
  }

  const params = Object.fromEntries(url.searchParams.entries());
  const filtros = lerFiltros(params);
  const supabase = await criarClienteServidor();
  const colunas = completo ? COLUNAS_EXPORTACAO_COMPLETA : COLUNAS_EXPORTACAO_PADRAO;

  const linhas: LinhaExportacao[] = [];
  for (let inicio = 0; inicio < LIMITE_LINHAS; inicio += LOTE) {
    const { data, error } = await consultaAlunos(supabase, sessao.academia.id, filtros, colunas, false).range(
      inicio,
      inicio + LOTE - 1,
    );
    if (error) {
      console.error("[exportar] falha na consulta", error.code);
      return erro(500, "Não foi possível gerar a exportação.");
    }
    const lote = (data ?? []) as unknown as LinhaExportacao[];
    linhas.push(...lote);
    if (lote.length < LOTE) break;
  }

  let faixaNome: string | null = null;
  if (filtros.faixa) {
    const { data } = await supabase.from("faixas").select("nome").eq("id", filtros.faixa).maybeSingle();
    faixaNome = data?.nome ?? null;
  }
  const descricao = descreverFiltros(filtros, faixaNome);

  // Auditoria de toda exportação (sem os dados exportados e sem os números da
  // busca, que podem ser CPF ou telefone).
  await supabase.rpc("registrar_auditoria", {
    p_academia_id: sessao.academia.id,
    p_acao: completo ? "alunos.exportacao_completa" : "alunos.exportacao",
    p_entidade: "alunos",
    p_entidade_id: null,
    p_detalhes: { formato, total: linhas.length, filtros: descricao.replace(/[\d.\-]{5,}/g, "•••"), campos: completo ? "completo" : "padrao" },
  });

  const nome = `alunos-cjj-${hojeISO()}${completo ? "-completo" : ""}`;
  const comuns = {
    "cache-control": "no-store, private",
    "x-content-type-options": "nosniff",
  };
  if (formato === "csv") {
    return new Response(gerarCsv(linhas, completo), {
      headers: { ...comuns, "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${nome}.csv"` },
    });
  }
  if (formato === "xlsx") {
    const buf = await gerarXlsx(linhas, completo, "Alunos — CJJ");
    return new Response(buf, {
      headers: {
        ...comuns,
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": `attachment; filename="${nome}.xlsx"`,
      },
    });
  }
  const pdf = gerarPdf(linhas, completo, {
    academia: sessao.academia.nome,
    filtros: descricao,
    geradoPor: sessao.usuario.nome,
  });
  return new Response(pdf, {
    headers: { ...comuns, "content-type": "application/pdf", "content-disposition": `attachment; filename="${nome}.pdf"` },
  });
}

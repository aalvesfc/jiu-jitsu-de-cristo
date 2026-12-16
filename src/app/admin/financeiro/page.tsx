import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, Wallet } from "lucide-react";
import { exigirPainel, tem } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { formatarDataBr } from "@/lib/validacao/idade";
import { CabecalhoPagina } from "@/components/painel/cabecalho-pagina";
import { AbasSituacao } from "@/modules/alunos/componentes/listagem/abas-situacao";
import { consultaFinanceiro, filtrosAtivosFinanceiro, lerFiltrosFinanceiro, type MovimentacaoListagem } from "@/modules/financeiro/consultas";
import { centavosDoBanco, formatarReais } from "@/modules/financeiro/dinheiro";
import { AcoesCabecalhoFinanceiro } from "@/modules/financeiro/componentes/acoes-cabecalho-financeiro";
import { BarraFiltrosFinanceiro } from "@/modules/financeiro/componentes/barra-filtros-financeiro";
import { TabelaFinanceiro, type LinhaFinanceiro } from "@/modules/financeiro/componentes/tabela-financeiro";

export const metadata: Metadata = { title: "Financeiro" };
// A importação lê cada documento com a IA e repete quando o Gemini está
// sobrecarregado: as ações desta página podem levar até 270 s (leitor-ia.ts).
export const maxDuration = 300;

const ABAS = [
  { valor: "", rotulo: "Todas", chave: "todas" },
  { valor: "entrada", rotulo: "Entradas", chave: "entrada" },
  { valor: "saida", rotulo: "Saídas", chave: "saida" },
] as const;

export default async function PaginaFinanceiro({ searchParams }: PageProps<"/admin/financeiro">) {
  const sessao = await exigirPainel();
  if (!tem(sessao, "financeiro.ver")) {
    return <CabecalhoPagina titulo="Financeiro" descricao="Você não tem permissão para ver o financeiro." />;
  }
  const filtros = lerFiltrosFinanceiro(await searchParams);
  const supabase = await criarClienteServidor();
  const academia = sessao.academia.id;
  const inicio = (filtros.pagina - 1) * filtros.porPagina;
  const contar = (tipo: "" | "entrada" | "saida") =>
    consultaFinanceiro(supabase, academia, { ...filtros, tipo }, "id").range(0, 0);

  const [lista, resumo, todas, entradas, saidas, pendencias] = await Promise.all([
    consultaFinanceiro(supabase, academia, filtros).range(inicio, inicio + filtros.porPagina - 1),
    supabase.rpc("financeiro_resumo", { p_academia_id: academia, p_de: filtros.de || undefined, p_ate: filtros.ate || undefined }),
    contar(""),
    contar("entrada"),
    contar("saida"),
    supabase.from("financeiro_pendencias").select("id", { count: "exact", head: true }).eq("academia_id", academia).eq("status", "aberta"),
  ]);
  const totalPendencias = pendencias.count ?? 0;

  const linhas: LinhaFinanceiro[] = ((lista.data ?? []) as unknown as MovimentacaoListagem[]).map((m) => ({
    id: m.id,
    tipo: m.tipo,
    descricao: m.descricao,
    nome_pessoa: m.nome_pessoa,
    centavos: centavosDoBanco(m.valor),
    data: m.data_movimentacao,
    forma: m.forma_pagamento,
    status: m.status,
    comprovantes: m.comprovantes,
  }));

  const r = (resumo.data ?? {}) as Record<string, string | number>;
  const saldo = centavosDoBanco(r.saldo);
  const periodo =
    filtros.de || filtros.ate
      ? `${filtros.de ? formatarDataBr(filtros.de) : "início"} a ${filtros.ate ? formatarDataBr(filtros.ate) : "hoje"}`
      : "todo o período";

  return (
    <>
      <CabecalhoPagina
        titulo="Financeiro"
        descricao="Entradas, saídas e prestação de contas do CJJ."
        trilha={[{ rotulo: "Painel", href: "/admin" }, { rotulo: "Financeiro" }]}
        acoes={<AcoesCabecalhoFinanceiro permissoes={sessao.permissoes} />}
      />

      {totalPendencias > 0 && (
        <Link
          href="/admin/financeiro?importacoes=pendencias"
          scroll={false}
          className="mb-4 flex items-center gap-3 rounded-2xl border border-alerta/60 bg-alerta-suave px-4 py-3 text-sm transition-colors hover:border-alerta focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:outline-none"
        >
          <AlertTriangle className="size-4 shrink-0 text-alerta" aria-hidden />
          <span className="flex-1">
            <strong>{totalPendencias} pendência{totalPendencias === 1 ? "" : "s"} de importação</strong> — documentos que não puderam ser lançados com segurança. Não afetam o saldo.
          </span>
          <span className="font-medium underline-offset-2 hover:underline">Ver</span>
        </Link>
      )}
      <section aria-label="Indicadores financeiros" className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="col-span-2 flex min-h-32 flex-col justify-between gap-3 rounded-2xl border border-primary/60 bg-card p-5">
          <div className="flex items-start justify-between gap-2">
            <span className="rotulo-secao pt-1 text-[0.7rem] text-muted-foreground">Saldo disponível</span>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground" aria-hidden>
              <Wallet className="size-4" />
            </span>
          </div>
          <span
            className={cn("numeros-tabulares titulo-display text-4xl font-light leading-none sm:text-5xl", saldo < 0 && "text-destructive")}
            data-testid="saldo-disponivel"
          >
            {resumo.error ? "—" : formatarReais(saldo)}
          </span>
          <span className="text-xs text-muted-foreground">Saldo geral acumulado: entradas confirmadas menos saídas confirmadas.</span>
        </div>
        <Indicador rotulo="Total de entradas" valor={centavosDoBanco(r.entradas)} detalhe={`Período: ${periodo}`} icone={ArrowDownLeft} tom="sucesso" />
        <Indicador rotulo="Total de saídas" valor={centavosDoBanco(r.saidas)} detalhe={`Período: ${periodo}`} icone={ArrowUpRight} tom="perigo" />
      </section>

      <div className="flex flex-col gap-4">
        <AbasSituacao
          parametro="tipo"
          rotulo="Tipo de movimentação"
          abas={ABAS}
          contagens={{ todas: todas.count ?? 0, entrada: entradas.count ?? 0, saida: saidas.count ?? 0 }}
        />
        <BarraFiltrosFinanceiro totalFiltros={filtrosAtivosFinanceiro(filtros)} />
        {lista.error ? (
          <p role="alert" className="rounded-lg border bg-perigo-suave p-4 text-sm">
            Não foi possível carregar as movimentações. Tente novamente.
          </p>
        ) : (
          <TabelaFinanceiro
            linhas={linhas}
            total={lista.count ?? 0}
            pagina={filtros.pagina}
            porPagina={filtros.porPagina}
            permissoes={sessao.permissoes}
          />
        )}
      </div>
    </>
  );
}

function Indicador({
  rotulo,
  valor,
  detalhe,
  icone: Icone,
  tom,
}: {
  rotulo: string;
  valor: number;
  detalhe: string;
  icone: React.ElementType;
  tom: "sucesso" | "perigo";
}) {
  return (
    <div className="flex min-h-32 flex-col justify-between gap-3 rounded-2xl border bg-card p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <span className="rotulo-secao pt-1 text-[0.7rem] text-muted-foreground">{rotulo}</span>
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-full border",
            tom === "sucesso" ? "border-sucesso/50 text-sucesso" : "border-destructive/50 text-destructive",
          )}
          aria-hidden
        >
          <Icone className="size-4" />
        </span>
      </div>
      <span className={cn("numeros-tabulares titulo-display text-2xl font-light leading-none sm:text-3xl", tom === "sucesso" ? "text-sucesso" : "text-destructive")}>
        {formatarReais(valor)}
      </span>
      <span className="text-xs text-muted-foreground">{detalhe}</span>
    </div>
  );
}

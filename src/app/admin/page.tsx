import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDownLeft, ArrowRight, ArrowUpRight, Hourglass, Inbox, ShieldCheck, UserCheck, UserPlus, Wallet } from "lucide-react";
import { exigirPainel, tem } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { hojeISO, formatarDataHora } from "@/lib/validacao/idade";
import { CabecalhoPagina, EstadoVazio } from "@/components/painel/cabecalho-pagina";
import { CartaoIndicador } from "@/components/painel/indicador";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FaixaBarra } from "@/components/marca/faixa";
import { SituacaoBadge } from "@/modules/alunos/componentes/situacao-badge";
import { ROTULO_SITUACAO, SITUACOES, type Situacao } from "@/modules/alunos/constantes";
import { GraficoMensal } from "@/modules/dashboard/grafico-mensal";
import { BarrasHorizontais } from "@/modules/dashboard/barras";
import { AbasDistribuicao } from "@/modules/dashboard/abas-distribuicao";
import { GraficoFinanceiro } from "@/modules/dashboard/grafico-financeiro";
import { montarMesesFinanceiro, ultimosMeses, type MesFinanceiro, type MovimentacaoMes } from "@/modules/dashboard/financeiro-mensal";
import { centavosDoBanco, formatarReais } from "@/modules/financeiro/dinheiro";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Dashboard" };

type Resumo = {
  indicadores: { total: number; ativos: number; pendentes: number; inativos: number; novos_mes: number; menores: number };
  evolucao_mensal: { mes: string; total: number }[];
  por_faixa: { faixa: string; cor: string; cor_secundaria: string | null; padrao: string; total: number }[];
  por_faixa_etaria: { faixa: string; total: number }[];
  por_situacao: { situacao: Situacao; total: number }[];
  recentes: { id: string; nome: string; situacao: Situacao; criado_em: string; idade: number; matricula: string | null }[];
};

type Financeiro = { saldo: number; entradas: number; saidas: number; meses: MesFinanceiro[] | null };

/**
 * Totais (resumo do banco) e a série dos últimos 12 meses: movimentações
 * confirmadas da janela, somadas por mês, com o saldo acumulado a partir do
 * saldo anterior à janela. Só para quem tem financeiro.ver (RLS e _exigir).
 */
async function carregarFinanceiro(supabase: Awaited<ReturnType<typeof criarClienteServidor>>, academiaId: string): Promise<Financeiro | null> {
  const meses = ultimosMeses(hojeISO());
  const inicio = `${meses[0]}-01`;
  const lerMovimentacoes = async (): Promise<MovimentacaoMes[] | null> => {
    const todas: MovimentacaoMes[] = [];
    const LOTE = 1000; // limite de linhas por resposta da API
    for (let de = 0; ; de += LOTE) {
      const { data, error } = await supabase
        .from("financeiro_listagem")
        .select("tipo, valor, data_movimentacao")
        .eq("academia_id", academiaId)
        .eq("status", "confirmado")
        .gte("data_movimentacao", inicio)
        .order("data_movimentacao")
        .order("id")
        .range(de, de + LOTE - 1);
      if (error) return null;
      todas.push(...(data as MovimentacaoMes[]));
      if (data.length < LOTE) return todas;
    }
  };
  const [geral, janela, movimentacoes] = await Promise.all([
    supabase.rpc("financeiro_resumo", { p_academia_id: academiaId }),
    supabase.rpc("financeiro_resumo", { p_academia_id: academiaId, p_de: inicio }),
    lerMovimentacoes(),
  ]);
  if (geral.error || !geral.data) return null;
  const g = geral.data as Record<string, string | number>;
  const anterior = janela.error || !janela.data ? null : centavosDoBanco((janela.data as Record<string, string | number>).saldo_anterior);
  return {
    saldo: centavosDoBanco(g.saldo),
    entradas: centavosDoBanco(g.entradas),
    saidas: centavosDoBanco(g.saidas),
    meses: anterior === null || !movimentacoes ? null : montarMesesFinanceiro(movimentacoes, anterior, meses),
  };
}

/** Professores ativos, com o tamanho da equipe técnica (só para quem tem a permissão). */
function CartaoProfessores({ equipe }: { equipe: { total: number; ativos: number } }) {
  return (
    <CartaoIndicador
      rotulo="Professores ativos"
      icone={ShieldCheck}
      valor={equipe.ativos}
      href="/admin/professores?situacao=ativo"
      detalhe={`de ${equipe.total} na equipe técnica`}
      acao="Ver professores"
      className={INDICADOR}
    />
  );
}

/**
 * No notebook (lg+) o Dashboard ocupa exatamente a altura da tela, sem rolar:
 * a grade divide o espaço que sobra e listas longas rolam dentro do cartão.
 * Abaixo de lg (celular e tablet) a página rola normalmente. O mínimo de
 * altura evita espremer tudo em telas muito baixas (aí a página rola).
 */
const TELA_CHEIA = "lg:flex lg:h-[calc(100dvh-4rem)] lg:min-h-[560px] lg:flex-col";
const GRADE = "grid grid-cols-1 gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-3 lg:grid-rows-[minmax(0,1.3fr)_minmax(0,1fr)]";
const CELULA = "flex flex-col lg:min-h-0";
const INDICADOR = "lg:min-h-0 lg:gap-1.5 lg:py-3.5 baixa:gap-1 baixa:py-2.5";
/** Cabeçalho do Dashboard: na tela baixa some a saudação e o título encolhe. */
const CABECALHO = "lg:mb-5 baixa:mb-3 baixa:[&_h1]:text-3xl baixa:[&_p]:hidden";
const CONTEUDO_CELULA = "lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:pt-3 lg:pb-4 baixa:pt-2 baixa:pb-3";

/** Saldo disponível, total de entradas e de saídas, e o gráfico mensal. */
/**
 * alto: o cartão ocupa duas linhas da grade (ainda sem alunos, ou só o
 * financeiro): totais lado a lado no topo e o gráfico embaixo. Sem alto
 * (uma linha só): totais numa coluna à esquerda, em blocos de mesma altura.
 */
function PainelFinanceiro({ fin, className, alto = false }: { fin: Financeiro; className?: string; alto?: boolean }) {
  const totais = [
    { rotulo: "Saldo disponível", valor: fin.saldo, icone: Wallet, href: "/admin/financeiro", detalhe: "entradas menos saídas confirmadas", tom: "saldo" },
    { rotulo: "Total de entradas", valor: fin.entradas, icone: ArrowDownLeft, href: "/admin/financeiro?tipo=entrada", detalhe: "todo o período", tom: "sucesso" },
    { rotulo: "Total de saídas", valor: fin.saidas, icone: ArrowUpRight, href: "/admin/financeiro?tipo=saida", detalhe: "todo o período", tom: "perigo" },
  ] as const;
  const temMovimento = fin.meses?.some((m) => m.entradas || m.saidas || m.saldo);
  return (
    <Card className={cn(CELULA, className)}>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>Financeiro</CardTitle>
        <Link href="/admin/financeiro" className="text-xs text-muted-foreground hover:text-foreground hover:underline">
          Ver financeiro
        </Link>
      </CardHeader>
      <CardContent className={cn("flex flex-col gap-6 lg:min-h-0 lg:flex-1 lg:pt-3 lg:pb-4 baixa:pt-2 baixa:pb-3", alto ? "lg:gap-5" : "lg:flex-row lg:gap-5")}>
        <ul className={cn("grid grid-cols-1 gap-3 sm:grid-cols-3 lg:shrink-0", !alto && "lg:flex lg:w-48 lg:flex-col lg:gap-2 baixa:gap-1.5")}>
          {totais.map((t) => (
            <li key={t.rotulo} className={cn(!alto && "lg:min-h-0 lg:flex-1")}>
              <Link
                href={t.href}
                aria-label={`${t.rotulo}: ${formatarReais(t.valor)}. Ver financeiro`}
                className={cn(
                  "group flex h-full flex-col gap-2 rounded-2xl border p-4 transition-colors hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:outline-none",
                  !alto && "lg:justify-center lg:gap-1 lg:rounded-xl lg:px-3.5 lg:py-2 baixa:gap-0.5 baixa:py-1",
                  t.tom === "saldo" && "border-primary/60",
                )}
              >
                {/* Valor em cima, nome embaixo. */}
                <span className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      "numeros-tabulares titulo-display text-2xl font-light leading-none whitespace-nowrap sm:text-3xl",
                      !alto && "lg:text-xl baixa:text-lg",
                      t.tom === "sucesso" && "text-sucesso",
                      (t.tom === "perigo" || (t.tom === "saldo" && t.valor < 0)) && "text-destructive",
                    )}
                  >
                    {formatarReais(t.valor)}
                  </span>
                  <span
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-full",
                      !alto && "lg:hidden",
                      t.tom === "saldo" && "bg-primary text-primary-foreground",
                      t.tom === "sucesso" && "border border-sucesso/50 text-sucesso",
                      t.tom === "perigo" && "border border-destructive/50 text-destructive",
                    )}
                    aria-hidden
                  >
                    <t.icone className="size-4" />
                  </span>
                </span>
                <span className={cn("rotulo-secao text-[0.7rem] text-muted-foreground", !alto && "lg:text-[0.6rem]")}>{t.rotulo}</span>
                <span className={cn("text-xs text-muted-foreground", !alto && "lg:hidden")}>{t.detalhe}</span>
              </Link>
            </li>
          ))}
        </ul>
        {fin.meses === null ? (
          <p role="alert" className="rounded-lg border bg-perigo-suave p-4 text-sm lg:self-start">
            Não foi possível carregar o gráfico mensal.
          </p>
        ) : temMovimento ? (
          <div className="lg:flex lg:min-h-0 lg:min-w-0 lg:flex-1 lg:flex-col">
            <p className="mb-2 text-sm font-medium lg:sr-only">Últimos 12 meses</p>
            <GraficoFinanceiro dados={fin.meses} className="lg:h-auto lg:min-h-0 lg:flex-1" />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground lg:flex lg:flex-1 lg:items-center lg:justify-center">
            Nenhuma movimentação confirmada nos últimos 12 meses.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export default async function Dashboard() {
  const sessao = await exigirPainel();
  const supabase = await criarClienteServidor();
  const academiaId = sessao.academia.id;
  // As três consultas são independentes: em paralelo, uma só ida e volta ao banco.
  const [indicadoresEquipe, fin, resumoAlunos] = await Promise.all([
    tem(sessao, "professores.ver") ? supabase.rpc("professores_indicadores", { p_academia_id: academiaId }) : null,
    tem(sessao, "financeiro.ver") ? carregarFinanceiro(supabase, academiaId) : null,
    tem(sessao, "alunos.ver") ? supabase.rpc("dashboard_resumo", { p_academia_id: academiaId }) : null,
  ]);
  const equipe = (indicadoresEquipe?.data ?? null) as { total: number; ativos: number } | null;
  if (!tem(sessao, "alunos.ver")) {
    return (
      <div className={TELA_CHEIA}>
        <CabecalhoPagina titulo="Dashboard" descricao={`Bem-vindo, ${sessao.usuario.nome}.`} className={CABECALHO} />
        {equipe && (
          <section aria-label="Indicadores" className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4 lg:shrink-0 baixa:mb-3">
            <CartaoProfessores equipe={equipe} />
          </section>
        )}
        {fin && <PainelFinanceiro fin={fin} alto className="lg:flex-1" />}
      </div>
    );
  }
  const error = resumoAlunos?.error ?? null;
  const r = (resumoAlunos?.data ?? null) as Resumo | null;
  const inicioMes = `${hojeISO().slice(0, 7)}-01`;

  if (error || !r) {
    return (
      <>
        <CabecalhoPagina titulo="Dashboard" />
        <p role="alert" className="rounded-lg border bg-perigo-suave p-4 text-sm">
          Não foi possível carregar os indicadores.
        </p>
      </>
    );
  }
  const i = r.indicadores;
  const vazio = i.total === 0 && r.recentes.length === 0;
  const situacoes = SITUACOES.map((s) => ({ s, total: r.por_situacao.find((x) => x.situacao === s)?.total ?? 0 })).filter(
    (x) => x.total > 0,
  );
  const etarias = r.por_faixa_etaria.filter((x) => x.total > 0);
  const semDados = <p className="text-sm text-muted-foreground">Sem dados.</p>;

  return (
    <div className={TELA_CHEIA}>
      <CabecalhoPagina
        titulo="Dashboard"
        descricao={`Olá, ${sessao.usuario.nome.split(" ")[0] || "equipe"}. Visão geral dos cadastros do CJJ.`}
        className={CABECALHO}
        acoes={
          <Button asChild variant="outline">
            <Link href="/admin/alunos">
              Ver alunos <ArrowRight />
            </Link>
          </Button>
        }
      />

      <section aria-label="Indicadores" className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4 lg:shrink-0 baixa:mb-3">
        <CartaoIndicador
          rotulo="Alunos ativos"
          icone={UserCheck}
          valor={i.ativos}
          href="/admin/alunos?situacao=ativo"
          detalhe={`de ${i.total} cadastrados`}
          className={INDICADOR}
        />
        <CartaoIndicador
          rotulo="Pendentes"
          icone={Hourglass}
          valor={i.pendentes}
          href="/admin/alunos?situacao=pendente"
          destaque={i.pendentes > 0}
          detalhe={i.pendentes > 0 ? "aguardando análise" : "nada para analisar"}
          className={INDICADOR}
        />
        <CartaoIndicador rotulo="Novos no mês" icone={UserPlus} valor={i.novos_mes} href={`/admin/alunos?de=${inicioMes}`} detalhe="cadastros desde o dia 1º" className={INDICADOR} />
        {equipe && <CartaoProfessores equipe={equipe} />}
      </section>

      {vazio ? (
        <div className={GRADE}>
          {fin && <PainelFinanceiro fin={fin} alto className="lg:col-span-2 lg:row-span-2" />}
          <Card className={cn(CELULA, "justify-center", fin ? "lg:row-span-2" : "lg:col-span-3 lg:row-span-2")}>
            <EstadoVazio
              icone={UserPlus}
              titulo="Nenhum aluno cadastrado ainda"
              descricao="Compartilhe o link do cadastro público ou cadastre o primeiro aluno manualmente."
              acao={
                <Button asChild>
                  <Link href="/admin/alunos">Ir para Alunos</Link>
                </Button>
              }
            />
          </Card>
        </div>
      ) : (
        <div className={GRADE}>
          {fin && <PainelFinanceiro fin={fin} className="lg:col-span-2" />}
          <Card className={CELULA}>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Inscrições recentes</CardTitle>
              <Link href="/admin/alunos?ordem=cadastro&dir=desc" className="text-xs text-muted-foreground hover:text-foreground hover:underline">
                Ver todas
              </Link>
            </CardHeader>
            <CardContent className={cn(CONTEUDO_CELULA, "lg:overflow-y-auto")}>
              {r.recentes.length ? (
                <ul className="flex flex-col divide-y">
                  {r.recentes.map((a) => (
                    <li key={a.id} className="py-3 first:pt-0 lg:py-2">
                      <Link href={`/admin/alunos/${a.id}`} className="flex items-center justify-between gap-3 rounded-md outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring/30">
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate text-sm font-medium">{a.nome}</span>
                          <span className="text-xs text-muted-foreground">
                            {a.idade} anos · {formatarDataHora(a.criado_em)}
                          </span>
                        </span>
                        <SituacaoBadge situacao={a.situacao} />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <EstadoVazio icone={Inbox} titulo="Nenhuma inscrição" className="py-6" />
              )}
            </CardContent>
          </Card>
          <Card className={cn(CELULA, "lg:col-span-2")}>
            <CardHeader className="flex-row items-baseline justify-between">
              <CardTitle>Evolução mensal dos cadastros</CardTitle>
              <CardDescription className="text-xs">Últimos 12 meses</CardDescription>
            </CardHeader>
            <CardContent className={CONTEUDO_CELULA}>
              <GraficoMensal dados={r.evolucao_mensal} className="lg:h-auto lg:min-h-0 lg:flex-1" />
            </CardContent>
          </Card>
          <Card className={cn(CELULA, !fin && "lg:col-span-3")}>
            <CardHeader className="flex-row items-baseline justify-between">
              <CardTitle>Distribuição</CardTitle>
              <CardDescription className="text-xs">Exceto arquivados e rejeitados</CardDescription>
            </CardHeader>
            <CardContent className={CONTEUDO_CELULA}>
              <AbasDistribuicao
                rotulo="Distribuição dos alunos"
                abas={[
                  {
                    chave: "situacao",
                    rotulo: "Situação",
                    conteudo: situacoes.length ? (
                      <BarrasHorizontais
                        itens={situacoes.map((x) => ({
                          chave: x.s,
                          titulo: ROTULO_SITUACAO[x.s],
                          rotulo: <SituacaoBadge situacao={x.s} />,
                          total: x.total,
                          href: `/admin/alunos?situacao=${x.s}`,
                        }))}
                      />
                    ) : (
                      semDados
                    ),
                  },
                  {
                    chave: "faixa",
                    rotulo: "Faixa",
                    conteudo: r.por_faixa.length ? (
                      <BarrasHorizontais
                        itens={r.por_faixa.map((f) => ({
                          chave: `${f.faixa}-${f.cor}-${f.padrao}`,
                          titulo: f.faixa,
                          rotulo: (
                            <>
                              <FaixaBarra faixa={{ nome: f.faixa, cor_principal: f.cor, cor_secundaria: f.cor_secundaria, padrao: f.padrao, cor_ponteira: "#111111" }} className="w-12" altura={10} />
                              <span className="truncate">{f.faixa}</span>
                            </>
                          ),
                          total: f.total,
                        }))}
                      />
                    ) : (
                      semDados
                    ),
                  },
                  {
                    chave: "idade",
                    rotulo: "Idade",
                    conteudo: etarias.length ? (
                      <BarrasHorizontais itens={etarias.map((e) => ({ chave: e.faixa, titulo: e.faixa, rotulo: `${e.faixa} anos`, total: e.total }))} />
                    ) : (
                      semDados
                    ),
                  },
                ]}
              />
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

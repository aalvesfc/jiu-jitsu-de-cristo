import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Baby, GraduationCap, Hourglass, Inbox, ShieldCheck, UserCheck, UserMinus, UserPlus, Users, Wallet } from "lucide-react";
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
import { centavosDoBanco, formatarReais } from "@/modules/financeiro/dinheiro";

export const metadata: Metadata = { title: "Dashboard" };

type Resumo = {
  indicadores: { total: number; ativos: number; pendentes: number; inativos: number; novos_mes: number; menores: number };
  evolucao_mensal: { mes: string; total: number }[];
  por_faixa: { faixa: string; cor: string; cor_secundaria: string | null; padrao: string; total: number }[];
  por_faixa_etaria: { faixa: string; total: number }[];
  por_situacao: { situacao: Situacao; total: number }[];
  recentes: { id: string; nome: string; situacao: Situacao; criado_em: string; idade: number; matricula: string | null }[];
};

/** Equipe técnica e saldo (cada um só para quem tem a permissão). */
function Complementares({ equipe, saldo }: { equipe: { total: number; ativos: number } | null; saldo: number | null }) {
  if (!equipe && saldo === null) return null;
  return (
    <section aria-label="Equipe técnica e financeiro" className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      {equipe && (
        <>
          <CartaoIndicador rotulo="Professores ativos" icone={ShieldCheck} valor={equipe.ativos} href="/admin/professores?situacao=ativo" acao="Ver professores" />
          <CartaoIndicador rotulo="Equipe técnica" icone={GraduationCap} valor={equipe.total} href="/admin/professores" detalhe="exceto arquivados" acao="Ver professores" />
        </>
      )}
      {saldo !== null && (
        <CartaoIndicador
          rotulo="Saldo disponível"
          icone={Wallet}
          valor={0}
          valorTexto={formatarReais(saldo)}
          href="/admin/financeiro"
          detalhe="entradas menos saídas confirmadas"
          acao="Ver financeiro"
        />
      )}
    </section>
  );
}

export default async function Dashboard() {
  const sessao = await exigirPainel();
  const supabase = await criarClienteServidor();
  const academiaId = sessao.academia.id;
  // As três consultas são independentes: em paralelo, uma só ida e volta ao banco.
  const [indicadoresEquipe, resumoFinanceiro, resumoAlunos] = await Promise.all([
    tem(sessao, "professores.ver") ? supabase.rpc("professores_indicadores", { p_academia_id: academiaId }) : null,
    tem(sessao, "financeiro.ver") ? supabase.rpc("financeiro_resumo", { p_academia_id: academiaId }) : null,
    tem(sessao, "alunos.ver") ? supabase.rpc("dashboard_resumo", { p_academia_id: academiaId }) : null,
  ]);
  const equipe = (indicadoresEquipe?.data ?? null) as { total: number; ativos: number } | null;
  const resumoFin = resumoFinanceiro?.data ?? null;
  const saldo = resumoFin ? centavosDoBanco((resumoFin as { saldo: string | number }).saldo) : null;
  if (!tem(sessao, "alunos.ver")) {
    return (
      <>
        <CabecalhoPagina titulo="Dashboard" descricao={`Bem-vindo, ${sessao.usuario.nome}.`} />
        <Complementares equipe={equipe} saldo={saldo} />
      </>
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

  return (
    <>
      <CabecalhoPagina
        titulo="Dashboard"
        descricao={`Olá, ${sessao.usuario.nome.split(" ")[0] || "equipe"}. Visão geral dos cadastros do CJJ.`}
        acoes={
          <Button asChild variant="outline">
            <Link href="/admin/alunos">
              Ver alunos <ArrowRight />
            </Link>
          </Button>
        }
      />

      <section aria-label="Indicadores" className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <CartaoIndicador rotulo="Cadastrados" icone={Users} valor={i.total} href="/admin/alunos" detalhe="exceto arquivados" />
        <CartaoIndicador rotulo="Ativos" icone={UserCheck} valor={i.ativos} href="/admin/alunos?situacao=ativo" />
        <CartaoIndicador rotulo="Pendentes" icone={Hourglass} valor={i.pendentes} href="/admin/alunos?situacao=pendente" destaque={i.pendentes > 0} detalhe={i.pendentes > 0 ? "aguardando análise" : undefined} />
        <CartaoIndicador rotulo="Inativos" icone={UserMinus} valor={i.inativos} href="/admin/alunos?situacao=inativo" />
        <CartaoIndicador rotulo="Novos no mês" icone={UserPlus} valor={i.novos_mes} href={`/admin/alunos?de=${inicioMes}`} />
        <CartaoIndicador rotulo="Menores de idade" icone={Baby} valor={i.menores} href="/admin/alunos?menor=sim" />
      </section>
      <Complementares equipe={equipe} saldo={saldo} />

      {vazio ? (
        <Card>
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
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Evolução mensal dos cadastros</CardTitle>
              <CardDescription>Últimos 12 meses</CardDescription>
            </CardHeader>
            <CardContent>
              <GraficoMensal dados={r.evolucao_mensal} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Por situação cadastral</CardTitle>
            </CardHeader>
            <CardContent>
              <BarrasHorizontais
                itens={situacoes.map((x) => ({
                  chave: x.s,
                  titulo: ROTULO_SITUACAO[x.s],
                  rotulo: <SituacaoBadge situacao={x.s} />,
                  total: x.total,
                  href: `/admin/alunos?situacao=${x.s}`,
                }))}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Distribuição por faixa</CardTitle>
              <CardDescription>Exceto arquivados e rejeitados</CardDescription>
            </CardHeader>
            <CardContent>
              {r.por_faixa.length ? (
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
                <p className="text-sm text-muted-foreground">Sem dados.</p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Distribuição por faixa etária</CardTitle>
              <CardDescription>Exceto arquivados e rejeitados</CardDescription>
            </CardHeader>
            <CardContent>
              {etarias.length ? (
                <BarrasHorizontais itens={etarias.map((e) => ({ chave: e.faixa, titulo: e.faixa, rotulo: `${e.faixa} anos`, total: e.total }))} />
              ) : (
                <p className="text-sm text-muted-foreground">Sem dados.</p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Inscrições recentes</CardTitle>
              <Link href="/admin/alunos?ordem=cadastro&dir=desc" className="text-xs text-muted-foreground hover:text-foreground hover:underline">
                Ver todas
              </Link>
            </CardHeader>
            <CardContent>
              {r.recentes.length ? (
                <ul className="flex flex-col divide-y">
                  {r.recentes.map((a) => (
                    <li key={a.id} className="py-3 first:pt-0">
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
        </div>
      )}
    </>
  );
}

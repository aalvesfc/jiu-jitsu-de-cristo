import type { Metadata } from "next";
import { env } from "@/lib/env";
import { exigirPainel, tem } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { CabecalhoPagina } from "@/components/painel/cabecalho-pagina";
import { CartaoIndicador } from "@/components/painel/indicador";
import { consultaAlunos, filtrosAtivos, lerFiltros, type AlunoListagem } from "@/modules/alunos/consultas";
import { BarraFiltros } from "@/modules/alunos/componentes/listagem/barra-filtros";
import { AbasSituacao } from "@/modules/alunos/componentes/listagem/abas-situacao";
import { TabelaAlunos, type LinhaAluno } from "@/modules/alunos/componentes/listagem/tabela-alunos";
import { AcoesCabecalhoAlunos } from "@/modules/alunos/componentes/listagem/acoes-cabecalho";

export const metadata: Metadata = { title: "Alunos" };

export default async function PaginaAlunos({ searchParams }: PageProps<"/admin/alunos">) {
  const sessao = await exigirPainel();
  if (!tem(sessao, "alunos.ver")) {
    return <CabecalhoPagina titulo="Alunos" descricao="Você não tem permissão para ver os alunos." />;
  }
  const filtros = lerFiltros(await searchParams);
  const supabase = await criarClienteServidor();
  const academia = sessao.academia.id;

  const inicio = (filtros.pagina - 1) * filtros.porPagina;
  const [lista, indicadores, faixas] = await Promise.all([
    consultaAlunos(supabase, academia, filtros).range(inicio, inicio + filtros.porPagina - 1),
    supabase.rpc("alunos_indicadores", { p_academia_id: academia }),
    supabase.from("faixas").select("id, nome, categoria").eq("academia_id", academia).order("ordem"),
  ]);

  const alunos = (lista.data ?? []) as unknown as AlunoListagem[];
  const total = lista.count ?? 0;

  // Fotos: URLs assinadas e temporárias (bucket privado).
  const caminhos = alunos.map((a) => a.foto_path).filter((p): p is string => Boolean(p));
  const urls = new Map<string, string>();
  if (caminhos.length) {
    const { data } = await supabase.storage.from("alunos-documentos").createSignedUrls(caminhos, 3600);
    for (const u of data ?? []) if (u.path && u.signedUrl) urls.set(u.path, u.signedUrl);
  }

  const linhas: LinhaAluno[] = alunos.map((a) => ({
    id: a.id,
    matricula: a.matricula,
    nome: a.nome,
    idade: a.idade,
    menor_idade: a.menor_idade,
    whatsapp_contato: a.whatsapp_contato,
    situacao: a.situacao,
    criado_em: a.criado_em,
    correcao_solicitada: a.correcao_solicitada,
    duplicidade_status: a.duplicidade_status,
    autorizacao_responsavel: a.autorizacao_responsavel,
    graduacao_validada: a.graduacao_validada,
    graus: a.graus,
    faixa: a.faixa_nome
      ? {
          nome: a.faixa_nome,
          cor_principal: a.faixa_cor_principal!,
          cor_secundaria: a.faixa_cor_secundaria,
          padrao: a.faixa_padrao ?? "solida",
          cor_ponteira: a.faixa_cor_ponteira ?? "#111111",
        }
      : null,
    fotoUrl: a.foto_path ? (urls.get(a.foto_path) ?? null) : null,
  }));

  const ind = (indicadores.data ?? {}) as Record<string, number>;

  return (
    <>
      <CabecalhoPagina
        titulo="Alunos"
        descricao="Cadastros, inscrições e situação dos alunos."
        trilha={[{ rotulo: "Painel", href: "/admin" }, { rotulo: "Alunos" }]}
        acoes={
          <AcoesCabecalhoAlunos
            linkCadastro={`${env.siteUrl}/cadastro`}
            podeCriar={tem(sessao, "alunos.criar")}
            podeExportar={tem(sessao, "alunos.exportar")}
            podeExportarSensivel={tem(sessao, "alunos.exportar_sensivel")}
          />
        }
      />
      <section aria-label="Indicadores" className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <CartaoIndicador rotulo="Total de alunos" valor={ind.total ?? 0} href="/admin/alunos" />
        <CartaoIndicador rotulo="Ativos" valor={ind.ativos ?? 0} href="/admin/alunos?situacao=ativo" />
        <CartaoIndicador rotulo="Pendentes" valor={ind.pendentes ?? 0} href="/admin/alunos?situacao=pendente" destaque={(ind.pendentes ?? 0) > 0} />
        <CartaoIndicador rotulo="Inativos" valor={ind.inativos ?? 0} href="/admin/alunos?situacao=inativo" />
      </section>
      <div className="flex flex-col gap-4">
        <AbasSituacao contagens={ind} />
        <BarraFiltros faixas={faixas.data ?? []} totalFiltros={filtrosAtivos(filtros)} />
        {lista.error ? (
          <p role="alert" className="rounded-lg border bg-perigo-suave p-4 text-sm">
            Não foi possível carregar os alunos. Tente novamente.
          </p>
        ) : (
          <TabelaAlunos
            linhas={linhas}
            total={total}
            pagina={filtros.pagina}
            porPagina={filtros.porPagina}
            ordem={filtros.ordem}
            direcao={filtros.direcao}
            permissoes={sessao.permissoes}
          />
        )}
      </div>
    </>
  );
}

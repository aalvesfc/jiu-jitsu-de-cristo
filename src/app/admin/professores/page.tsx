import type { Metadata } from "next";
import { GraduationCap, KeyRound, UserCheck, UserMinus } from "lucide-react";
import { exigirPainel, tem } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { CabecalhoPagina } from "@/components/painel/cabecalho-pagina";
import { CartaoIndicador } from "@/components/painel/indicador";
import { AbasSituacao } from "@/modules/alunos/componentes/listagem/abas-situacao";
import { consultaProfessores, filtrosAtivosProfessores, lerFiltrosProfessores, type ProfessorListagem } from "@/modules/professores/consultas";
import { BarraFiltrosProfessores } from "@/modules/professores/componentes/listagem/barra-filtros-professores";
import { TabelaProfessores, type LinhaProfessor } from "@/modules/professores/componentes/listagem/tabela-professores";
import { AcoesCabecalhoProfessores } from "@/modules/professores/componentes/listagem/acoes-cabecalho-professores";
import type { FuncaoTecnicaRef, ModalidadeRef } from "@/modules/professores/constantes";

export const metadata: Metadata = { title: "Professores" };

const ABAS = [
  { valor: "", rotulo: "Todos", chave: "total" },
  { valor: "ativo", rotulo: "Ativos", chave: "ativos" },
  { valor: "inativo", rotulo: "Inativos", chave: "inativos" },
] as const;

export default async function PaginaProfessores({ searchParams }: PageProps<"/admin/professores">) {
  const sessao = await exigirPainel();
  if (!tem(sessao, "professores.ver")) {
    return <CabecalhoPagina titulo="Professores" descricao="Você não tem permissão para ver os professores." />;
  }
  const filtros = lerFiltrosProfessores(await searchParams);
  const supabase = await criarClienteServidor();
  const academia = sessao.academia.id;

  const inicio = (filtros.pagina - 1) * filtros.porPagina;
  const [lista, indicadores, faixas, funcoes, modalidades] = await Promise.all([
    consultaProfessores(supabase, academia, filtros).range(inicio, inicio + filtros.porPagina - 1),
    supabase.rpc("professores_indicadores", { p_academia_id: academia }),
    supabase.from("faixas").select("id, nome, categoria, max_graus").eq("academia_id", academia).order("ordem"),
    supabase.from("funcoes_tecnicas").select("codigo, nome").eq("academia_id", academia).order("ordem"),
    supabase.from("modalidades").select("codigo, nome").eq("academia_id", academia).order("ordem"),
  ]);

  const professores = (lista.data ?? []) as unknown as ProfessorListagem[];
  const total = lista.count ?? 0;

  // Fotos: URLs assinadas e temporárias (bucket privado).
  const caminhos = professores.map((p) => p.foto_path).filter((p): p is string => Boolean(p));
  const urls = new Map<string, string>();
  if (caminhos.length) {
    const { data } = await supabase.storage.from("professores-documentos").createSignedUrls(caminhos, 3600);
    for (const u of data ?? []) if (u.path && u.signedUrl) urls.set(u.path, u.signedUrl);
  }

  const linhas: LinhaProfessor[] = professores.map((p) => ({
    id: p.id,
    codigo: p.codigo,
    nome: p.nome,
    apelido: p.apelido,
    funcao_nome: p.funcao_nome,
    whatsapp: p.whatsapp,
    email: p.email,
    tipo_vinculo: p.tipo_vinculo,
    situacao: p.situacao,
    acesso_status: p.acesso_status,
    aluno_id: p.aluno_id,
    graus: p.graus,
    faixa: p.faixa_nome
      ? {
          nome: p.faixa_nome,
          cor_principal: p.faixa_cor_principal!,
          cor_secundaria: p.faixa_cor_secundaria,
          padrao: p.faixa_padrao ?? "solida",
          cor_ponteira: p.faixa_cor_ponteira ?? "#111111",
        }
      : null,
    fotoUrl: p.foto_path ? (urls.get(p.foto_path) ?? null) : null,
  }));

  const ind = (indicadores.data ?? {}) as Record<string, number>;
  const acao = "Filtrar professores";

  return (
    <>
      <CabecalhoPagina
        titulo="Professores"
        descricao="Gerencie a equipe técnica do CJJ."
        trilha={[{ rotulo: "Painel", href: "/admin" }, { rotulo: "Professores" }]}
        acoes={<AcoesCabecalhoProfessores podeCriar={tem(sessao, "professores.criar")} podeExportar={tem(sessao, "professores.exportar")} />}
      />
      <section aria-label="Indicadores" className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <CartaoIndicador rotulo="Total da equipe" valor={ind.total ?? 0} href="/admin/professores" icone={GraduationCap} acao={acao} />
        <CartaoIndicador rotulo="Ativos" valor={ind.ativos ?? 0} href="/admin/professores?situacao=ativo" icone={UserCheck} acao={acao} />
        <CartaoIndicador rotulo="Inativos" valor={ind.inativos ?? 0} href="/admin/professores?situacao=inativo" icone={UserMinus} acao={acao} />
        <CartaoIndicador rotulo="Com acesso" valor={ind.com_acesso ?? 0} href="/admin/professores?acesso=ativo" icone={KeyRound} acao={acao} />
      </section>
      <div className="flex flex-col gap-4">
        <AbasSituacao contagens={ind} abas={ABAS} />
        <BarraFiltrosProfessores
          faixas={faixas.data ?? []}
          funcoes={(funcoes.data ?? []) as FuncaoTecnicaRef[]}
          modalidades={(modalidades.data ?? []) as ModalidadeRef[]}
          totalFiltros={filtrosAtivosProfessores(filtros)}
        />
        {lista.error ? (
          <p role="alert" className="rounded-lg border bg-perigo-suave p-4 text-sm">
            Não foi possível carregar os professores. Tente novamente.
          </p>
        ) : (
          <TabelaProfessores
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

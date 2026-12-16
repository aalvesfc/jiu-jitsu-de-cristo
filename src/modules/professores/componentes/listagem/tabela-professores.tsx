"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, GraduationCap, Link2 } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { EstadoVazio } from "@/components/painel/cabecalho-pagina";
import { FaixaRotulo } from "@/components/marca/faixa";
import { cn } from "@/lib/utils";
import { useUrlParams } from "@/lib/hooks/use-url-params";
import { formatarTelefone } from "@/lib/validacao/telefone";
import { TIPOS_VINCULO, type AcessoStatus, type SituacaoProfessor } from "../../constantes";
import { AcessoBadge, SituacaoProfessorBadge } from "../selos";
import { AcoesProfessor } from "../acoes-professor";
import { ModalProfessor } from "../modal-professor";

export type LinhaProfessor = {
  id: string;
  codigo: string;
  nome: string;
  apelido: string | null;
  funcao_nome: string;
  whatsapp: string;
  email: string | null;
  tipo_vinculo: string;
  situacao: SituacaoProfessor;
  acesso_status: AcessoStatus;
  aluno_id: string | null;
  graus: number;
  faixa: { nome: string; cor_principal: string; cor_secundaria: string | null; padrao: string; cor_ponteira: string } | null;
  fotoUrl: string | null;
};

type Coluna = { chave: string; rotulo: string; ordenavel?: string };

const COLUNAS: Coluna[] = [
  { chave: "nome", rotulo: "Nome", ordenavel: "nome" },
  { chave: "funcao", rotulo: "Função", ordenavel: "funcao" },
  { chave: "faixa", rotulo: "Faixa e graus", ordenavel: "faixa" },
  { chave: "whatsapp", rotulo: "WhatsApp" },
  { chave: "vinculo", rotulo: "Vínculo" },
  { chave: "situacao", rotulo: "Situação" },
  { chave: "acesso", rotulo: "Acesso" },
];

const rotuloVinculo = (v: string) => TIPOS_VINCULO.find((t) => t.valor === v)?.rotulo ?? v;

export function TabelaProfessores({
  linhas,
  total,
  pagina,
  porPagina,
  ordem,
  direcao,
  permissoes,
}: {
  linhas: LinhaProfessor[];
  total: number;
  pagina: number;
  porPagina: number;
  ordem: string;
  direcao: "asc" | "desc";
  permissoes: string[];
}) {
  const { definir, pendente } = useUrlParams();
  const router = useRouter();
  const [editando, setEditando] = React.useState<string | null>(null);
  const paginas = Math.max(1, Math.ceil(total / porPagina));

  function ordenar(campo: string) {
    const novaDir = ordem === campo ? (direcao === "asc" ? "desc" : "asc") : "asc";
    definir({ ordem: campo, dir: novaDir });
  }

  if (linhas.length === 0) {
    return (
      <div className="rounded-xl border bg-card">
        <EstadoVazio icone={GraduationCap} titulo="Nenhum professor encontrado" descricao="Ajuste a busca ou os filtros, ou cadastre um novo professor." />
      </div>
    );
  }

  const alunoTambem = (l: LinhaProfessor) =>
    l.aluno_id ? (
      <Tooltip>
        <TooltipTrigger asChild>
          <Link2 className="size-3.5 shrink-0 text-primary" aria-label="Também é aluno" />
        </TooltipTrigger>
        <TooltipContent>Também é aluno</TooltipContent>
      </Tooltip>
    ) : null;

  return (
    <div className={cn("flex flex-col gap-4 transition-opacity", pendente && "opacity-60")} aria-busy={pendente}>
      {/* Notebook e tablet largo: tabela */}
      <div className="hidden overflow-hidden rounded-xl border bg-card lg:block">
        <div className="relative overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Lista de professores</caption>
            <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="w-12 py-3 pl-4">
                  <span className="sr-only">Foto</span>
                </th>
                {COLUNAS.map((c) => (
                  <th
                    key={c.chave}
                    scope="col"
                    className="px-3 py-3 font-medium whitespace-nowrap"
                    aria-sort={ordem === c.ordenavel ? (direcao === "asc" ? "ascending" : "descending") : undefined}
                  >
                    {c.ordenavel ? (
                      <button
                        type="button"
                        onClick={() => ordenar(c.ordenavel!)}
                        className="inline-flex items-center gap-1 rounded hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:outline-none"
                      >
                        {c.rotulo}
                        {ordem === c.ordenavel ? (
                          direcao === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />
                        ) : (
                          <ArrowUpDown className="size-3 opacity-40" />
                        )}
                      </button>
                    ) : (
                      c.rotulo
                    )}
                  </th>
                ))}
                <th scope="col" className="w-12 pr-4">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {linhas.map((l) => (
                <tr key={l.id} className="transition-colors hover:bg-muted/30">
                  <td className="py-3 pl-4">
                    <Avatar nome={l.nome} src={l.fotoUrl} />
                  </td>
                  <td className="max-w-[260px] px-3 py-3">
                    <div className="flex items-center gap-2">
                      <Link href={`/admin/professores/${l.id}`} className="truncate font-medium hover:underline">
                        {l.nome}
                      </Link>
                      {alunoTambem(l)}
                    </div>
                    <span className="font-mono text-xs text-muted-foreground">
                      {l.codigo}
                      {l.apelido ? <span className="font-sans"> · {l.apelido}</span> : null}
                    </span>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">{l.funcao_nome}</td>
                  <td className="px-3 py-3">
                    <FaixaRotulo faixa={l.faixa} graus={l.graus} />
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">{formatarTelefone(l.whatsapp)}</td>
                  <td className="px-3 py-3 whitespace-nowrap text-muted-foreground">{rotuloVinculo(l.tipo_vinculo)}</td>
                  <td className="px-3 py-3">
                    <SituacaoProfessorBadge situacao={l.situacao} />
                  </td>
                  <td className="px-3 py-3">
                    <AcessoBadge acesso={l.acesso_status} />
                  </td>
                  <td className="pr-4 text-right">
                    <AcoesProfessor professor={l} permissoes={permissoes} aoEditar={() => setEditando(l.id)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Celular e tablet: cartões */}
      <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:hidden" aria-label="Lista de professores">
        {linhas.map((l) => (
          <li key={l.id} className="flex items-start gap-3 rounded-xl border bg-card p-3">
            <Avatar nome={l.nome} src={l.fotoUrl} className="size-11" />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <Link href={`/admin/professores/${l.id}`} className="truncate font-medium">
                  {l.nome}
                </Link>
                {alunoTambem(l)}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span className="font-mono">{l.codigo}</span>
                <span>{l.funcao_nome}</span>
                <span>{rotuloVinculo(l.tipo_vinculo)}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <SituacaoProfessorBadge situacao={l.situacao} />
                <AcessoBadge acesso={l.acesso_status} />
                <FaixaRotulo faixa={l.faixa} graus={l.graus} />
              </div>
            </div>
            <AcoesProfessor professor={l} permissoes={permissoes} aoEditar={() => setEditando(l.id)} />
          </li>
        ))}
      </ul>

      <nav className="flex flex-col items-center justify-between gap-3 sm:flex-row" aria-label="Paginação">
        <p className="text-xs text-muted-foreground">
          {(pagina - 1) * porPagina + 1}–{Math.min(pagina * porPagina, total)} de {total} professor{total === 1 ? "" : "es"}
        </p>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            Por página
            <NativeSelect className="h-9 w-20 py-0 md:h-9" value={porPagina} onChange={(e) => definir({ por: e.target.value })} aria-label="Itens por página">
              {[20, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </NativeSelect>
          </label>
          <Button variant="outline" size="icon-sm" disabled={pagina <= 1} onClick={() => definir({ pagina: pagina - 1 })} aria-label="Página anterior">
            <ChevronLeft />
          </Button>
          <span className="numeros-tabulares min-w-16 text-center text-xs">
            {pagina} / {paginas}
          </span>
          <Button variant="outline" size="icon-sm" disabled={pagina >= paginas} onClick={() => definir({ pagina: pagina + 1 })} aria-label="Próxima página">
            <ChevronRight />
          </Button>
        </div>
      </nav>

      <ModalProfessor aberto={editando !== null} professorId={editando} aoFechar={() => setEditando(null)} aoSalvar={() => router.refresh()} />
    </div>
  );
}

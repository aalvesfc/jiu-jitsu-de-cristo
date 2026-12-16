"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, FilePenLine, ShieldAlert, Users } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { EstadoVazio } from "@/components/painel/cabecalho-pagina";
import { FaixaRotulo } from "@/components/marca/faixa";
import { cn } from "@/lib/utils";
import { useUrlParams } from "@/lib/hooks/use-url-params";
import { formatarDataBr } from "@/lib/validacao/idade";
import { formatarTelefone } from "@/lib/validacao/telefone";
import { SituacaoBadge } from "../situacao-badge";
import { AcoesAluno } from "../acoes-aluno";
import { ModalAluno } from "../modal-aluno";
import type { Situacao } from "../../constantes";

export type LinhaAluno = {
  id: string;
  matricula: string | null;
  nome: string;
  idade: number;
  menor_idade: boolean;
  whatsapp_contato: string | null;
  situacao: Situacao;
  criado_em: string;
  correcao_solicitada: boolean;
  duplicidade_status: "nenhuma" | "suspeita" | "descartada";
  autorizacao_responsavel: "nao_aplicavel" | "pendente" | "confirmada";
  graduacao_validada: boolean;
  graus: number;
  faixa: { nome: string; cor_principal: string; cor_secundaria: string | null; padrao: string; cor_ponteira: string } | null;
  fotoUrl: string | null;
};

type Coluna = { chave: string; rotulo: string; ordenavel?: string; className?: string };

const COLUNAS: Coluna[] = [
  { chave: "nome", rotulo: "Nome completo", ordenavel: "nome" },
  { chave: "matricula", rotulo: "Matrícula", ordenavel: "matricula" },
  { chave: "idade", rotulo: "Idade", ordenavel: "idade", className: "text-right" },
  { chave: "faixa", rotulo: "Faixa e graus", ordenavel: "faixa" },
  { chave: "whatsapp", rotulo: "WhatsApp" },
  { chave: "cadastro", rotulo: "Cadastro", ordenavel: "cadastro" },
  { chave: "situacao", rotulo: "Situação", ordenavel: "situacao" },
];

export function TabelaAlunos({
  linhas,
  total,
  pagina,
  porPagina,
  ordem,
  direcao,
  permissoes,
}: {
  linhas: LinhaAluno[];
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
    const novaDir = ordem === campo ? (direcao === "asc" ? "desc" : "asc") : campo === "cadastro" ? "desc" : "asc";
    definir({ ordem: campo, dir: novaDir });
  }

  if (linhas.length === 0) {
    return (
      <div className="rounded-xl border bg-card">
        <EstadoVazio icone={Users} titulo="Nenhum aluno encontrado" descricao="Ajuste a busca ou os filtros, ou cadastre um novo aluno." />
      </div>
    );
  }

  const sinais = (l: LinhaAluno) => (
    <span className="inline-flex items-center gap-1">
      {l.duplicidade_status === "suspeita" && (
        <Tooltip>
          <TooltipTrigger asChild>
            <AlertTriangle className="size-3.5 text-alerta" aria-label="Possível duplicidade" />
          </TooltipTrigger>
          <TooltipContent>Possível cadastro duplicado</TooltipContent>
        </Tooltip>
      )}
      {l.correcao_solicitada && (
        <Tooltip>
          <TooltipTrigger asChild>
            <FilePenLine className="size-3.5 text-info" aria-label="Correção solicitada" />
          </TooltipTrigger>
          <TooltipContent>Correção solicitada</TooltipContent>
        </Tooltip>
      )}
      {l.menor_idade && l.autorizacao_responsavel === "pendente" && (
        <Tooltip>
          <TooltipTrigger asChild>
            <ShieldAlert className="size-3.5 text-alerta" aria-label="Autorização do responsável pendente" />
          </TooltipTrigger>
          <TooltipContent>Autorização do responsável pendente</TooltipContent>
        </Tooltip>
      )}
    </span>
  );

  return (
    <div className={cn("flex flex-col gap-4 transition-opacity", pendente && "opacity-60")} aria-busy={pendente}>
      {/* Desktop: tabela */}
      <div className="hidden overflow-hidden rounded-xl border bg-card md:block">
        <div className="relative overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Lista de alunos</caption>
            <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="w-12 py-3 pl-4">
                  <span className="sr-only">Foto</span>
                </th>
                {COLUNAS.map((c) => (
                  <th
                    key={c.chave}
                    scope="col"
                    className={cn("px-3 py-3 font-medium whitespace-nowrap", c.className)}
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
                      <Link href={`/admin/alunos/${l.id}`} className="truncate font-medium hover:underline">
                        {l.nome}
                      </Link>
                      {sinais(l)}
                    </div>
                  </td>
                  <td className="px-3 py-3 font-mono text-xs whitespace-nowrap text-muted-foreground">{l.matricula ?? "—"}</td>
                  <td className="numeros-tabulares px-3 py-3 text-right">{l.idade}</td>
                  <td className="px-3 py-3">
                    <FaixaRotulo faixa={l.faixa} graus={l.graus} validada={l.graduacao_validada} />
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">{formatarTelefone(l.whatsapp_contato)}</td>
                  <td className="numeros-tabulares px-3 py-3 whitespace-nowrap text-muted-foreground">{formatarDataBr(l.criado_em)}</td>
                  <td className="px-3 py-3">
                    <SituacaoBadge situacao={l.situacao} />
                  </td>
                  <td className="pr-4 text-right">
                    <AcoesAluno aluno={l} permissoes={permissoes} aoEditar={() => setEditando(l.id)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Celular: cartões */}
      <ul className="flex flex-col gap-2 md:hidden" aria-label="Lista de alunos">
        {linhas.map((l) => (
          <li key={l.id} className="flex items-start gap-3 rounded-xl border bg-card p-3">
            <Avatar nome={l.nome} src={l.fotoUrl} className="size-11" />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <Link href={`/admin/alunos/${l.id}`} className="truncate font-medium">
                  {l.nome}
                </Link>
                {sinais(l)}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span>{l.idade} anos</span>
                {l.matricula && <span className="font-mono">{l.matricula}</span>}
                <span>{formatarDataBr(l.criado_em)}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <SituacaoBadge situacao={l.situacao} />
                <FaixaRotulo faixa={l.faixa} graus={l.graus} validada={l.graduacao_validada} />
              </div>
            </div>
            <AcoesAluno aluno={l} permissoes={permissoes} aoEditar={() => setEditando(l.id)} />
          </li>
        ))}
      </ul>

      {/* Paginação */}
      <nav className="flex flex-col items-center justify-between gap-3 sm:flex-row" aria-label="Paginação">
        <p className="text-xs text-muted-foreground">
          {(pagina - 1) * porPagina + 1}–{Math.min(pagina * porPagina, total)} de {total} aluno{total === 1 ? "" : "s"}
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

      <ModalAluno aberto={editando !== null} alunoId={editando} aoFechar={() => setEditando(null)} aoSalvar={() => router.refresh()} />
    </div>
  );
}

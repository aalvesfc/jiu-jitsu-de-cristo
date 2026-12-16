"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Ban, ChevronLeft, ChevronRight, Eye, MoreHorizontal, Paperclip, Pencil, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { NativeSelect } from "@/components/ui/native-select";
import { EstadoVazio } from "@/components/painel/cabecalho-pagina";
import { cn } from "@/lib/utils";
import { useUrlParams } from "@/lib/hooks/use-url-params";
import { formatarDataBr } from "@/lib/validacao/idade";
import { DialogoMotivo } from "@/modules/alunos/componentes/acoes-aluno";
import { ROTULO_FORMA, ROTULO_TIPO, type FormaPagamento, type StatusMovimentacao, type TipoMovimentacao } from "../constantes";
import { formatarReais } from "../dinheiro";
import { cancelarMovimentacao } from "../acoes";
import { ModalDetalhes } from "./modal-detalhes";
import { ModalMovimentacao } from "./modal-movimentacao";

export type LinhaFinanceiro = {
  id: string;
  tipo: TipoMovimentacao;
  descricao: string;
  nome_pessoa: string | null;
  centavos: number;
  data: string;
  forma: FormaPagamento;
  status: StatusMovimentacao;
  comprovantes: number;
};

function Valor({ l, className }: { l: LinhaFinanceiro; className?: string }) {
  const cancelada = l.status === "cancelado";
  return (
    <span
      className={cn(
        "numeros-tabulares font-semibold whitespace-nowrap",
        cancelada ? "text-muted-foreground line-through" : l.tipo === "entrada" ? "text-sucesso" : "text-destructive",
        className,
      )}
    >
      {formatarReais(l.centavos, l.tipo === "entrada" ? "+" : "-")}
    </span>
  );
}

function SeloComprovante({ n }: { n: number }) {
  return n > 0 ? (
    <span className="inline-flex items-center gap-1 text-xs text-foreground">
      <Paperclip className="size-3.5 text-primary" aria-hidden /> {n}
      <span className="sr-only">comprovante{n === 1 ? "" : "s"}</span>
    </span>
  ) : (
    <span className="text-xs text-muted-foreground">Sem</span>
  );
}

export function TabelaFinanceiro({
  linhas,
  total,
  pagina,
  porPagina,
  permissoes,
}: {
  linhas: LinhaFinanceiro[];
  total: number;
  pagina: number;
  porPagina: number;
  permissoes: string[];
}) {
  const { definir, pendente } = useUrlParams();
  const router = useRouter();
  const [detalhe, setDetalhe] = React.useState<string | null>(null);
  const [editando, setEditando] = React.useState<{ id: string; tipo: TipoMovimentacao } | null>(null);
  const [cancelando, setCancelando] = React.useState<LinhaFinanceiro | null>(null);
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const pode = (p: string) => permissoes.includes(p);

  const atualizar = React.useCallback(() => router.refresh(), [router]);

  function acoes(l: LinhaFinanceiro) {
    const ativa = l.status === "confirmado";
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Ações: ${l.descricao}`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem onSelect={() => setDetalhe(l.id)}>
            <Eye /> Ver detalhes
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDetalhe(l.id)}>
            <Paperclip /> Ver comprovantes
          </DropdownMenuItem>
          {ativa && pode("financeiro.editar") && (
            <DropdownMenuItem onSelect={() => setEditando({ id: l.id, tipo: l.tipo })}>
              <Pencil /> Editar
            </DropdownMenuItem>
          )}
          {ativa && pode("financeiro.cancelar") && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => setCancelando(l)}>
                <Ban /> Cancelar
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  const modais = (
    <>
      <ModalDetalhes
        movimentacaoId={detalhe}
        permissoes={permissoes}
        aoFechar={() => setDetalhe(null)}
        aoEditar={(id, tipo) => {
          setDetalhe(null);
          setEditando({ id, tipo });
        }}
        aoMudar={atualizar}
      />
      <ModalMovimentacao
        aberto={editando !== null}
        tipo={editando?.tipo ?? "entrada"}
        movimentacaoId={editando?.id ?? null}
        podeAnexar={pode("financeiro.comprovantes")}
        aoFechar={() => setEditando(null)}
        aoSalvar={atualizar}
      />
      <Dialog open={cancelando !== null} onOpenChange={(a) => !a && setCancelando(null)}>
        {cancelando && (
          <DialogoMotivo
            titulo="Cancelar movimentação"
            descricao={`${ROTULO_TIPO[cancelando.tipo]} de ${formatarReais(cancelando.centavos)} (${cancelando.descricao}). Ela sai do saldo, mas continua disponível para consulta. Esta ação não pode ser desfeita.`}
            obrigatorio
            botao="Cancelar movimentação"
            perigo
            aoConfirmar={async (motivo) => {
              if (motivo.length < 3) return "Descreva o motivo do cancelamento.";
              const r = await cancelarMovimentacao(cancelando.id, motivo);
              if (!r.ok) return r.erro;
              toast.success("Movimentação cancelada.");
              setCancelando(null);
              atualizar();
              return null;
            }}
          />
        )}
      </Dialog>
    </>
  );

  if (linhas.length === 0) {
    return (
      <div className="rounded-xl border bg-card">
        <EstadoVazio
          icone={Wallet}
          titulo="Nenhuma movimentação encontrada"
          descricao="Ajuste a busca ou os filtros, ou registre uma nova entrada ou saída."
        />
        {modais}
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col gap-4 transition-opacity", pendente && "opacity-60")} aria-busy={pendente}>
      {/* Notebook: tabela */}
      <div className="hidden overflow-hidden rounded-xl border bg-card lg:block">
        <div className="relative overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Movimentações financeiras, das mais recentes para as mais antigas</caption>
            <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="py-3 pl-4 font-medium">Data</th>
                <th scope="col" className="px-3 py-3 font-medium">Descrição</th>
                <th scope="col" className="px-3 py-3 font-medium">Contribuinte / destinatário</th>
                <th scope="col" className="px-3 py-3 font-medium">Forma</th>
                <th scope="col" className="px-3 py-3 font-medium">Tipo</th>
                <th scope="col" className="px-3 py-3 text-right font-medium">Valor</th>
                <th scope="col" className="px-3 py-3 font-medium">Comprovante</th>
                <th scope="col" className="w-12 pr-4">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {linhas.map((l) => (
                <tr key={l.id} className={cn("transition-colors hover:bg-muted/30", l.status === "cancelado" && "opacity-70")}>
                  <td className="numeros-tabulares py-3 pl-4 whitespace-nowrap">{formatarDataBr(l.data)}</td>
                  <td className="max-w-[280px] px-3 py-3">
                    <button type="button" onClick={() => setDetalhe(l.id)} className="block max-w-full truncate text-left font-medium hover:underline">
                      {l.descricao}
                    </button>
                    {l.status === "cancelado" && (
                      <Badge variant="perigo" className="mt-1">
                        Cancelada
                      </Badge>
                    )}
                  </td>
                  <td className="max-w-[220px] truncate px-3 py-3">{l.nome_pessoa ?? <span className="text-muted-foreground">—</span>}</td>
                  <td className="px-3 py-3 whitespace-nowrap text-muted-foreground">{ROTULO_FORMA[l.forma]}</td>
                  <td className="px-3 py-3">
                    <Badge variant={l.tipo === "entrada" ? "sucesso" : "perigo"}>{ROTULO_TIPO[l.tipo]}</Badge>
                  </td>
                  <td className="px-3 py-3 text-right">
                    <Valor l={l} />
                  </td>
                  <td className="px-3 py-3">
                    <SeloComprovante n={l.comprovantes} />
                  </td>
                  <td className="pr-4 text-right">
                    {acoes(l)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Celular e tablet: cartões */}
      <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:hidden" aria-label="Movimentações financeiras">
        {linhas.map((l) => (
          <li key={l.id} className={cn("flex items-start gap-3 rounded-xl border bg-card p-3", l.status === "cancelado" && "opacity-75")}>
            <button type="button" onClick={() => setDetalhe(l.id)} className="flex min-w-0 flex-1 flex-col gap-1.5 text-left">
              <div className="flex items-start justify-between gap-2">
                <span className="line-clamp-2 font-medium">{l.descricao}</span>
                <Valor l={l} className="text-sm" />
              </div>
              {l.nome_pessoa && <span className="truncate text-sm text-muted-foreground">{l.nome_pessoa}</span>}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span className="numeros-tabulares">{formatarDataBr(l.data)}</span>
                <span>{ROTULO_FORMA[l.forma]}</span>
                <SeloComprovante n={l.comprovantes} />
                {l.status === "cancelado" && <Badge variant="perigo">Cancelada</Badge>}
              </div>
            </button>
            {acoes(l)}
          </li>
        ))}
      </ul>

      <nav className="flex flex-col items-center justify-between gap-3 sm:flex-row" aria-label="Paginação">
        <p className="text-xs text-muted-foreground">
          {(pagina - 1) * porPagina + 1}–{Math.min(pagina * porPagina, total)} de {total} movimentaç{total === 1 ? "ão" : "ões"}
        </p>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 text-xs whitespace-nowrap text-muted-foreground">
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
      {modais}
    </div>
  );
}

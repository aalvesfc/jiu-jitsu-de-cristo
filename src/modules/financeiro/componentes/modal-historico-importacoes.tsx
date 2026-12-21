"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, CircleAlert, CopyCheck, Eye, FileText, Inbox, Loader2, Minus, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { formatarDataBr, formatarDataHora } from "@/lib/validacao/idade";
import { DESCRICAO_PADRAO_ENTRADA, ROTULO_FORMA, type FormaPagamento, type TipoMovimentacao } from "../constantes";
import { centavosDoBanco, formatarReais } from "../dinheiro";
import type { MovimentacaoEntrada } from "../schema";
import {
  historicoImportacoes,
  liberarDocumentoParaReenvio,
  resolverPendencia,
  urlDocumentoImportado,
  type DocumentoHistorico,
  type LoteHistorico,
  type PendenciaResumo,
} from "../importacao/acoes";
import { ModalMovimentacao } from "./modal-movimentacao";

export type AbaHistorico = "pendencias" | "importacoes";

export function ModalHistoricoImportacoes({
  aba,
  podeResolver,
  aoFechar,
}: {
  aba: AbaHistorico | null;
  podeResolver: boolean;
  aoFechar: () => void;
}) {
  return (
    <Dialog open={aba !== null} onOpenChange={(a) => !a && aoFechar()}>
      {aba && <Conteudo abaInicial={aba} podeResolver={podeResolver} />}
    </Dialog>
  );
}

const ROTULO_DOC: Record<string, string> = { comprovante: "Comprovante", extrato: "Extrato", outro: "Não reconhecido" };

function Conteudo({ abaInicial, podeResolver }: { abaInicial: AbaHistorico; podeResolver: boolean }) {
  const router = useRouter();
  const [aba, setAba] = React.useState<AbaHistorico>(abaInicial);
  const [dados, setDados] = React.useState<{ lotes: LoteHistorico[]; pendencias: PendenciaResumo[] } | null>(null);
  const [registrando, setRegistrando] = React.useState<{ p: PendenciaResumo; tipo: TipoMovimentacao } | null>(null);
  const [descartando, setDescartando] = React.useState<PendenciaResumo | null>(null);
  const [liberando, setLiberando] = React.useState<DocumentoHistorico | null>(null);
  const [ocupado, setOcupado] = React.useState(false);

  const carregar = React.useCallback(async () => {
    const r = await historicoImportacoes();
    if (!r.ok) {
      toast.error(r.erro);
      setDados({ lotes: [], pendencias: [] });
      return;
    }
    setDados(r.dados);
  }, []);

  React.useEffect(() => {
    let ativo = true;
    historicoImportacoes().then((r) => {
      if (!ativo) return;
      if (r.ok) setDados(r.dados);
      else {
        toast.error(r.erro);
        setDados({ lotes: [], pendencias: [] });
      }
    });
    return () => {
      ativo = false;
    };
  }, []);

  async function abrirDocumento(id: string) {
    const r = await urlDocumentoImportado(id);
    if (!r.ok) return toast.error(r.erro);
    window.open(r.dados.url, "_blank", "noopener,noreferrer");
  }

  function preencher(p: PendenciaResumo, tipo: TipoMovimentacao): Partial<MovimentacaoEntrada> {
    const nome = tipo === "entrada" ? p.dados.pagador : p.dados.recebedor;
    const forma = p.dados.forma === "cartao" && tipo === "entrada" ? "outros" : (p.dados.forma ?? "");
    return {
      nome_pessoa: nome ?? "",
      valor: p.dados.valor ? formatarReais(centavosDoBanco(p.dados.valor)).replace("R$ ", "") : "",
      ...(p.dados.data ? { data: formatarDataBr(p.dados.data) } : {}),
      descricao: tipo === "entrada" ? DESCRICAO_PADRAO_ENTRADA : (p.dados.descricao ?? ""),
      forma_pagamento: forma,
    };
  }

  async function liberar() {
    if (!liberando) return;
    setOcupado(true);
    const r = await liberarDocumentoParaReenvio(liberando.id);
    setOcupado(false);
    if (!r.ok) return toast.error(r.erro);
    toast.success("Arquivo liberado: já pode ser enviado de novo.");
    setLiberando(null);
    await carregar();
    router.refresh();
  }

  async function descartar() {
    if (!descartando) return;
    setOcupado(true);
    const r = await resolverPendencia(descartando.id, null);
    setOcupado(false);
    if (!r.ok) return toast.error(r.erro);
    toast.success("Pendência descartada.");
    setDescartando(null);
    await carregar();
    router.refresh();
  }

  return (
    <DialogContent tamanho="lg">
      <DialogHeader>
        <DialogTitle>Importações</DialogTitle>
        <DialogDescription>Documentos enviados, resultado de cada um e pendências para corrigir.</DialogDescription>
      </DialogHeader>
      <div role="tablist" aria-label="Seções" className="flex gap-2 border-b px-5 py-3">
        {(
          [
            ["pendencias", `Pendências${dados ? ` (${dados.pendencias.length})` : ""}`],
            ["importacoes", "Histórico"],
          ] as const
        ).map(([v, r]) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={aba === v}
            onClick={() => setAba(v)}
            className={cn(
              "inline-flex h-9 items-center rounded-full border px-4 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/30",
              aba === v ? "border-primary bg-primary text-primary-foreground" : "border-input text-muted-foreground hover:text-foreground",
            )}
          >
            {r}
          </button>
        ))}
      </div>
      <DialogBody className="flex flex-col gap-3">
        {!dados ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)
        ) : aba === "pendencias" ? (
          dados.pendencias.length === 0 ? (
            <Vazio texto="Nenhuma pendência. Tudo o que foi importado está resolvido." />
          ) : (
            <ul className="flex flex-col gap-2">
              {dados.pendencias.map((p) => (
                <li key={p.id} className="flex flex-col gap-2 rounded-xl border p-3">
                  <p className="flex items-start gap-2 text-sm font-medium">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-alerta" aria-hidden />
                    {p.motivo}
                  </p>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-4">
                    <Dado rotulo="Valor" valor={p.dados.valor ? formatarReais(centavosDoBanco(p.dados.valor)) : "—"} />
                    <Dado rotulo="Data" valor={formatarDataBr(p.dados.data)} />
                    <Dado rotulo="Pagador" valor={p.dados.pagador ?? "—"} />
                    <Dado rotulo="Recebedor" valor={p.dados.recebedor ?? "—"} />
                    {p.dados.forma && <Dado rotulo="Forma" valor={ROTULO_FORMA[p.dados.forma as FormaPagamento] ?? p.dados.forma} />}
                  </dl>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="button" variant="ghost" size="sm" onClick={() => abrirDocumento(p.documento_id)}>
                      <Eye /> <span className="max-w-48 truncate">{p.documento || "Documento"}</span>
                    </Button>
                    {podeResolver && (
                      <>
                        <span className="flex-1" />
                        {p.tipo_sugerido !== "saida" && (
                          <Button type="button" size="sm" onClick={() => setRegistrando({ p, tipo: "entrada" })}>
                            <Plus /> Registrar entrada
                          </Button>
                        )}
                        {p.tipo_sugerido !== "entrada" && (
                          <Button type="button" size="sm" variant="secondary" onClick={() => setRegistrando({ p, tipo: "saida" })}>
                            <Minus /> Registrar saída
                          </Button>
                        )}
                        <Button type="button" size="sm" variant="ghost" className="text-destructive" onClick={() => setDescartando(p)}>
                          <Trash2 /> Descartar
                        </Button>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )
        ) : dados.lotes.length === 0 ? (
          <Vazio texto="Nenhum documento importado ainda." />
        ) : (
          <ol className="flex flex-col gap-3">
            {dados.lotes.map((l) => (
              <li key={l.id} className="rounded-xl border">
                <p className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-xs text-muted-foreground">
                  <span>{formatarDataHora(l.criado_em)}</span>
                  <span>Enviado por {l.responsavel}</span>
                </p>
                <ul className="divide-y">
                  {l.documentos.map((d) => (
                    <li key={d.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
                      <IconeDoc status={d.status} pendencias={d.pendencias} />
                      <div className="flex min-w-0 flex-1 basis-[calc(100%-2rem)] flex-col sm:basis-0">
                        <span className="truncate font-medium">{d.nome}</span>
                        <span className="text-xs text-muted-foreground">
                          {d.status === "processado"
                            ? `${ROTULO_DOC[d.tipo_documento ?? "outro"]} · ${d.cadastradas} cadastrada(s) · ${d.duplicidades} duplicidade(s) · ${d.pendencias} pendência(s)${d.ignoradas ? ` · ${d.ignoradas} ignorada(s)` : ""}${d.transferencias_internas ? ` · ${d.transferencias_internas} transferência(s) entre contas do CJJ (o saldo não muda)` : ""}`
                            : d.status === "duplicado"
                              ? "Arquivo já importado antes (ignorado)"
                              : d.status === "processando"
                                ? "Em processamento"
                                : `Erro: ${d.mensagem ?? "falha no processamento"}`}
                        </span>
                      </div>
                      {((podeResolver && d.podeLiberar) || d.temArquivo) && (
                      <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
                      {podeResolver && d.podeLiberar && (
                        <Button type="button" variant="outline" size="sm" onClick={() => setLiberando(d)}>
                          <RotateCcw /> Liberar para novo envio
                        </Button>
                      )}
                      {d.temArquivo && (
                        <Button type="button" variant="ghost" size="icon-sm" aria-label={`Ver ${d.nome}`} onClick={() => abrirDocumento(d.id)}>
                          <FileText />
                        </Button>
                      )}
                      </div>
                      )}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        )}
      </DialogBody>

      {registrando && (
        <ModalMovimentacao
          aberto
          tipo={registrando.tipo}
          movimentacaoId={null}
          podeAnexar={false}
          preenchimento={preencher(registrando.p, registrando.tipo)}
          aoFechar={() => setRegistrando(null)}
          aoSalvar={async (id) => {
            const r = await resolverPendencia(registrando.p.id, id);
            if (!r.ok) toast.error(r.erro);
            await carregar();
            router.refresh();
          }}
        />
      )}
      <Dialog open={liberando !== null} onOpenChange={(a) => !a && !ocupado && setLiberando(null)}>
        <DialogContent tamanho="sm">
          <DialogHeader>
            <DialogTitle>Liberar para novo envio</DialogTitle>
            <DialogDescription>
              {liberando?.nome} não gerou nenhum lançamento. Ao liberar, o mesmo arquivo poderá ser enviado de novo e lido outra vez. O registro atual fica no histórico.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setLiberando(null)} disabled={ocupado}>
              Voltar
            </Button>
            <Button type="button" onClick={liberar} carregando={ocupado}>
              Liberar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={descartando !== null} onOpenChange={(a) => !a && setDescartando(null)}>
        <DialogContent tamanho="sm">
          <DialogHeader>
            <DialogTitle>Descartar pendência</DialogTitle>
            <DialogDescription>Nada será lançado no financeiro. O documento continua no histórico de importações.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setDescartando(null)}>
              Voltar
            </Button>
            <Button type="button" variant="destructive" onClick={descartar} carregando={ocupado}>
              Descartar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DialogContent>
  );
}

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-muted-foreground">{rotulo}</dt>
      <dd className="truncate">{valor}</dd>
    </div>
  );
}

function Vazio({ texto }: { texto: string }) {
  return (
    <p className="flex flex-col items-center gap-2 py-8 text-center text-sm text-muted-foreground">
      <Inbox className="size-6" aria-hidden />
      {texto}
    </p>
  );
}

function IconeDoc({ status, pendencias }: { status: string; pendencias: number }) {
  if (status === "erro") return <CircleAlert className="size-4 shrink-0 text-destructive" aria-label="Erro" />;
  if (status === "duplicado") return <CopyCheck className="size-4 shrink-0 text-muted-foreground" aria-label="Já importado" />;
  if (status === "processando") return <Loader2 className="size-4 shrink-0 animate-spin" aria-label="Em processamento" />;
  if (pendencias > 0) return <AlertTriangle className="size-4 shrink-0 text-alerta" aria-label="Com pendências" />;
  return <CheckCircle2 className="size-4 shrink-0 text-sucesso" aria-label="Processado" />;
}

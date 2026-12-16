"use client";

import * as React from "react";
import { toast } from "sonner";
import { Ban, Download, Eye, FileText, History, ImageIcon, Paperclip, Pencil, RefreshCw, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { formatarDataBr, formatarDataHora } from "@/lib/validacao/idade";
import { DialogoMotivo } from "@/modules/alunos/componentes/acoes-aluno";
import { ACEITAR_COMPROVANTES, ROTULO_FORMA, ROTULO_TIPO } from "../constantes";
import { centavosDoBanco, formatarReais } from "../dinheiro";
import { prepararArquivoEnvio } from "@/lib/arquivos/preparar-envio";
import {
  cancelarMovimentacao,
  carregarDetalhes,
  enviarComprovantes,
  removerComprovante,
  substituirComprovante,
  urlComprovante,
  type ComprovanteResumo,
  type DetalhesMovimentacao,
} from "../acoes";

const ROTULO_EVENTO: Record<string, string> = {
  "financeiro.entrada_registrada": "Entrada registrada",
  "financeiro.saida_registrada": "Saída registrada",
  "financeiro.movimentacao_editada": "Movimentação editada",
  "financeiro.movimentacao_cancelada": "Movimentação cancelada",
  "financeiro.comprovante_anexado": "Comprovante anexado",
  "financeiro.comprovante_removido": "Comprovante removido",
  "financeiro.pendencia_resolvida": "Pendência de importação resolvida",
};

function tamanhoLegivel(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

export function ModalDetalhes({
  movimentacaoId,
  permissoes,
  aoFechar,
  aoEditar,
  aoMudar,
}: {
  movimentacaoId: string | null;
  permissoes: string[];
  aoFechar: () => void;
  aoEditar: (id: string, tipo: "entrada" | "saida") => void;
  aoMudar: () => void;
}) {
  return (
    <Dialog open={movimentacaoId !== null} onOpenChange={(a) => !a && aoFechar()}>
      {movimentacaoId && (
        <ConteudoDetalhes key={movimentacaoId} id={movimentacaoId} permissoes={permissoes} aoEditar={aoEditar} aoMudar={aoMudar} aoFechar={aoFechar} />
      )}
    </Dialog>
  );
}

function ConteudoDetalhes({
  id,
  permissoes,
  aoEditar,
  aoMudar,
  aoFechar,
}: {
  id: string;
  permissoes: string[];
  aoEditar: (id: string, tipo: "entrada" | "saida") => void;
  aoMudar: () => void;
  aoFechar: () => void;
}) {
  const [d, setD] = React.useState<DetalhesMovimentacao | null>(null);
  const [cancelando, setCancelando] = React.useState(false);
  const [enviando, setEnviando] = React.useState(false);
  const pode = (p: string) => permissoes.includes(p);

  const recarregar = React.useCallback(async () => {
    const r = await carregarDetalhes(id);
    if (!r.ok) {
      toast.error(r.erro);
      aoFechar();
      return;
    }
    setD(r.dados);
  }, [id, aoFechar]);

  React.useEffect(() => {
    let ativo = true;
    carregarDetalhes(id).then((r) => {
      if (!ativo) return;
      if (r.ok) setD(r.dados);
      else {
        toast.error(r.erro);
        aoFechar();
      }
    });
    return () => {
      ativo = false;
    };
  }, [id, aoFechar]);

  async function anexar(lista: FileList | null) {
    if (!lista?.length) return;
    setEnviando(true);
    let enviados = 0;
    for (const a of Array.from(lista)) {
      const preparado = await prepararArquivoEnvio(a);
      if (!preparado.ok) {
        toast.error(preparado.erro);
        continue;
      }
      const fd = new FormData();
      fd.append("arquivo", preparado.arquivo);
      const r = await enviarComprovantes(id, fd);
      if (r.ok) enviados++;
      else toast.error(`${a.name}: ${r.erro}`);
    }
    setEnviando(false);
    if (enviados) toast.success(enviados === 1 ? "Comprovante anexado." : `${enviados} comprovantes anexados.`);
    await recarregar();
    aoMudar();
  }

  if (!d) {
    return (
      <DialogContent tamanho="lg">
        <DialogHeader>
          <DialogTitle>Detalhes da movimentação</DialogTitle>
          <DialogDescription>Carregando…</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-3" aria-busy="true">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </DialogBody>
      </DialogContent>
    );
  }

  const entrada = d.tipo === "entrada";
  const cancelada = d.status === "cancelado";
  const valor = centavosDoBanco(d.valor);
  const podeComprovantes = pode("financeiro.comprovantes") && !cancelada;

  return (
    <DialogContent tamanho="lg">
      <DialogHeader>
        <DialogTitle className="flex flex-wrap items-center gap-2">
          {ROTULO_TIPO[d.tipo]}
          {cancelada && <Badge variant="perigo">Cancelada</Badge>}
        </DialogTitle>
        <DialogDescription>{d.descricao}</DialogDescription>
      </DialogHeader>
      <DialogBody className="flex flex-col gap-6">
        <p
          className={cn(
            "numeros-tabulares titulo-display text-3xl font-light",
            cancelada ? "text-muted-foreground line-through" : entrada ? "text-sucesso" : "text-destructive",
          )}
        >
          {formatarReais(valor, entrada ? "+" : "-")}
        </p>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          <Item rotulo="Data" valor={`${formatarDataBr(d.data_movimentacao)}${d.hora_movimentacao ? ` às ${d.hora_movimentacao.slice(0, 5)}` : ""}`} />
          <Item rotulo="Forma" valor={ROTULO_FORMA[d.forma_pagamento]} />
          <Item rotulo={entrada ? "Contribuinte" : "Destinatário"} valor={d.nome_pessoa ?? "—"} />
          <Item rotulo="Registrada em" valor={`${formatarDataHora(d.criado_em)}${d.origem === "importacao" ? " · importação automática" : ""}`} />
          {(d.banco_origem || d.banco_destino) && <Item rotulo="Bancos" valor={`${d.banco_origem ?? "—"} → ${d.banco_destino ?? "—"}`} />}
          {(d.e2e_id || d.identificador_transacao) && <Item rotulo="Identificador" valor={d.e2e_id ?? d.identificador_transacao ?? ""} />}
          {d.observacoes && <Item rotulo="Observações internas" valor={d.observacoes} largo />}
          {cancelada && (
            <Item rotulo="Cancelamento" valor={`${formatarDataHora(d.cancelado_em)} — ${d.motivo_cancelamento ?? ""}`} largo />
          )}
        </dl>

        <section aria-labelledby="fin-comprovantes" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 id="fin-comprovantes" className="rotulo-secao text-xs text-muted-foreground">
              Comprovantes ({d.comprovantes.length})
            </h3>
            {podeComprovantes && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-primary/70 px-3.5 py-1.5 text-xs font-medium transition-colors hover:bg-primary/10 focus-within:ring-2 focus-within:ring-ring">
                <Paperclip className="size-3.5" aria-hidden /> {enviando ? "Enviando…" : "Anexar"}
                <input
                  type="file"
                  multiple
                  accept={ACEITAR_COMPROVANTES}
                  className="sr-only"
                  disabled={enviando}
                  onChange={(ev) => {
                    void anexar(ev.target.files);
                    ev.target.value = "";
                  }}
                />
              </label>
            )}
          </div>
          {d.comprovantes.length === 0 ? (
            <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">Nenhum comprovante anexado.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {d.comprovantes.map((c) => (
                <LinhaComprovante key={c.id} c={c} podeGerenciar={podeComprovantes} aoMudar={async () => (await recarregar(), aoMudar())} />
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="fin-historico" className="flex flex-col gap-3">
          <h3 id="fin-historico" className="rotulo-secao flex items-center gap-1.5 text-xs text-muted-foreground">
            <History className="size-3.5" aria-hidden /> Histórico
          </h3>
          <ol className="flex flex-col gap-3 border-l pl-4">
            {d.historico.map((h, i) => (
              <li key={i} className="flex flex-col gap-0.5 text-sm">
                <span className="font-medium">{ROTULO_EVENTO[h.acao] ?? "Alteração"}</span>
                <span className="text-xs text-muted-foreground">
                  {formatarDataHora(h.criado_em)} · {h.usuario}
                </span>
                {h.linhas.map((l, j) => (
                  <span key={j} className="text-xs break-words">
                    {l}
                  </span>
                ))}
              </li>
            ))}
          </ol>
        </section>
      </DialogBody>
      {!cancelada && (pode("financeiro.editar") || pode("financeiro.cancelar")) && (
        <DialogFooter>
          {pode("financeiro.cancelar") && (
            <Button type="button" variant="ghost" className="text-destructive" onClick={() => setCancelando(true)}>
              <Ban /> Cancelar movimentação
            </Button>
          )}
          {pode("financeiro.editar") && (
            <Button type="button" onClick={() => aoEditar(d.id, d.tipo)}>
              <Pencil /> Editar
            </Button>
          )}
        </DialogFooter>
      )}
      <Dialog open={cancelando} onOpenChange={setCancelando}>
        {cancelando && (
          <DialogoMotivo
            titulo="Cancelar movimentação"
            descricao={`${ROTULO_TIPO[d.tipo]} de ${formatarReais(valor)}. Ela sai do saldo, mas continua disponível para consulta. Esta ação não pode ser desfeita.`}
            obrigatorio
            botao="Cancelar movimentação"
            perigo
            aoConfirmar={async (motivo) => {
              if (motivo.length < 3) return "Descreva o motivo do cancelamento.";
              const r = await cancelarMovimentacao(d.id, motivo);
              if (!r.ok) return r.erro;
              toast.success("Movimentação cancelada.");
              setCancelando(false);
              await recarregar();
              aoMudar();
              return null;
            }}
          />
        )}
      </Dialog>
    </DialogContent>
  );
}

function Item({ rotulo, valor, largo }: { rotulo: string; valor: string; largo?: boolean }) {
  return (
    <div className={cn("flex flex-col gap-0.5", largo && "sm:col-span-2")}>
      <dt className="text-xs text-muted-foreground">{rotulo}</dt>
      <dd className="break-words whitespace-pre-line">{valor}</dd>
    </div>
  );
}

function LinhaComprovante({ c, podeGerenciar, aoMudar }: { c: ComprovanteResumo; podeGerenciar: boolean; aoMudar: () => Promise<void> }) {
  const [previa, setPrevia] = React.useState<string | null>(null);
  const [confirmar, setConfirmar] = React.useState(false);
  const [ocupado, setOcupado] = React.useState<string | null>(null);
  const imagem = c.tipo.startsWith("image/");

  async function abrir(baixar: boolean) {
    setOcupado(baixar ? "baixar" : "ver");
    const r = await urlComprovante(c.id, baixar);
    setOcupado(null);
    if (!r.ok) return toast.error(r.erro);
    if (!baixar && imagem) return setPrevia(r.dados.url);
    if (baixar) window.location.assign(r.dados.url);
    else window.open(r.dados.url, "_blank", "noopener,noreferrer");
  }

  async function substituir(lista: FileList | null) {
    const a = lista?.[0];
    if (!a) return;
    setOcupado("substituir");
    const preparado = await prepararArquivoEnvio(a);
    if (!preparado.ok) {
      setOcupado(null);
      return toast.error(preparado.erro);
    }
    const fd = new FormData();
    fd.append("arquivo", preparado.arquivo);
    const r = await substituirComprovante(c.id, fd);
    setOcupado(null);
    if (!r.ok) return toast.error(r.erro);
    toast.success("Comprovante substituído.");
    await aoMudar();
  }

  async function remover() {
    setOcupado("remover");
    const r = await removerComprovante(c.id);
    setOcupado(null);
    setConfirmar(false);
    if (!r.ok) return toast.error(r.erro);
    toast.success("Comprovante removido.");
    await aoMudar();
  }

  const Icone = imagem ? ImageIcon : FileText;
  return (
    <li className="flex flex-col gap-2 rounded-xl border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-primary/40 text-primary" aria-hidden>
          <Icone className="size-4" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-medium">{c.nome}</span>
          <span className="text-xs text-muted-foreground">
            {tamanhoLegivel(c.tamanho)} · {formatarDataHora(c.criado_em)}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="icon-sm" aria-label={`Ver ${c.nome}`} onClick={() => abrir(false)} carregando={ocupado === "ver"}>
            {ocupado !== "ver" && <Eye />}
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label={`Baixar ${c.nome}`} onClick={() => abrir(true)} carregando={ocupado === "baixar"}>
            {ocupado !== "baixar" && <Download />}
          </Button>
          {podeGerenciar && (
            <>
              <label
                className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-accent focus-within:ring-2 focus-within:ring-ring"
                aria-label={`Substituir ${c.nome}`}
                title="Substituir"
              >
                <RefreshCw className={cn("size-4", ocupado === "substituir" && "animate-spin")} aria-hidden />
                <input
                  type="file"
                  accept={ACEITAR_COMPROVANTES}
                  className="sr-only"
                  disabled={ocupado !== null}
                  onChange={(ev) => {
                    void substituir(ev.target.files);
                    ev.target.value = "";
                  }}
                />
              </label>
              <Button type="button" variant="ghost" size="icon-sm" className="text-destructive" aria-label={`Remover ${c.nome}`} onClick={() => setConfirmar(true)}>
                <Trash2 />
              </Button>
            </>
          )}
        </div>
      </div>
      {previa && (
        <div className="flex flex-col gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- URL temporária assinada do bucket privado */}
          <img src={previa} alt={`Comprovante ${c.nome}`} className="max-h-[60dvh] w-full rounded-lg border object-contain" />
          <Button type="button" variant="ghost" size="sm" className="self-end" onClick={() => setPrevia(null)}>
            Fechar visualização
          </Button>
        </div>
      )}
      <Dialog open={confirmar} onOpenChange={setConfirmar}>
        <DialogContent tamanho="sm">
          <DialogHeader>
            <DialogTitle>Remover comprovante</DialogTitle>
            <DialogDescription>
              “{c.nome}” deixará de aparecer nesta movimentação. A remoção fica registrada no histórico.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setConfirmar(false)}>
              Voltar
            </Button>
            <Button type="button" variant="destructive" onClick={remover} carregando={ocupado === "remover"}>
              Remover
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </li>
  );
}

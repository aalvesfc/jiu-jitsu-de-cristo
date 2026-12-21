"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, CircleAlert, CopyCheck, FileUp, Loader2, Paperclip, Settings2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Campo } from "@/components/ui/field";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { centavosDoBanco, formatarReais } from "../dinheiro";
import { mensagemConclusao } from "../importacao/leitura";
import { prepararArquivoEnvio } from "@/lib/arquivos/preparar-envio";
import {
  concluirImportacao,
  configurarImportacao,
  estadoImportacao,
  importarDocumento,
  iniciarImportacao,
  type ContaCjj,
  type EstadoImportacao,
  type ResultadoDocumento,
} from "../importacao/acoes";
import { ContasCjj } from "./contas-cjj";

const ACEITAR = "application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif,.pdf,.jpg,.jpeg,.png,.webp,.heic,.heif";
const MAX_ARQUIVOS = 30;
const SIMULTANEOS = 2;

type Etapa = "carregando" | "configurar" | "escolher" | "processando" | "concluido";
type Item = { arquivo: File; estado: "fila" | "lendo" | "pronto"; resultado?: ResultadoDocumento };

export function ModalImportacao({ aberto, aoFechar, aoVerPendencias }: { aberto: boolean; aoFechar: () => void; aoVerPendencias: () => void }) {
  return (
    <Dialog open={aberto} onOpenChange={(a) => !a && aoFechar()}>
      {aberto && <ConteudoImportacao aoFechar={aoFechar} aoVerPendencias={aoVerPendencias} />}
    </Dialog>
  );
}

function ConteudoImportacao({ aoFechar, aoVerPendencias }: { aoFechar: () => void; aoVerPendencias: () => void }) {
  const router = useRouter();
  const [etapa, setEtapa] = React.useState<Etapa>("carregando");
  const [estado, setEstado] = React.useState<EstadoImportacao | null>(null);
  const [erro, setErro] = React.useState<string | null>(null);
  const [itens, setItens] = React.useState<Item[]>([]);
  const [saldo, setSaldo] = React.useState<string | null>(null);
  const processando = etapa === "processando";

  React.useEffect(() => {
    let ativo = true;
    estadoImportacao().then((r) => {
      if (!ativo) return;
      if (!r.ok) {
        setErro(r.erro);
        setEtapa("escolher");
        return;
      }
      setEstado(r.dados);
      setEtapa(r.dados.titulares.length ? "escolher" : "configurar");
    });
    return () => {
      ativo = false;
    };
  }, []);

  function adicionar(lista: FileList | null) {
    if (!lista) return;
    setErro(null);
    const novos = Array.from(lista).map((arquivo) => ({ arquivo, estado: "fila" as const }));
    setItens((atual) => {
      const juntos = [...atual, ...novos];
      if (juntos.length > MAX_ARQUIVOS) setErro(`Envie no máximo ${MAX_ARQUIVOS} arquivos por vez.`);
      return juntos.slice(0, MAX_ARQUIVOS);
    });
  }

  async function enviar() {
    if (!itens.length) return setErro("Selecione ao menos um arquivo.");
    setErro(null);
    const lote = await iniciarImportacao();
    if (!lote.ok) return setErro(lote.erro);
    setEtapa("processando");
    let proximo = 0;
    const trabalhar = async () => {
      while (proximo < itens.length) {
        const i = proximo++;
        setItens((a) => a.map((x, j) => (j === i ? { ...x, estado: "lendo" } : x)));
        let resultado: ResultadoDocumento;
        const preparado = await prepararArquivoEnvio(itens[i].arquivo);
        if (!preparado.ok) {
          resultado = falhou(itens[i].arquivo.name, preparado.erro);
        } else {
          try {
            const fd = new FormData();
            fd.append("arquivo", preparado.arquivo);
            const r = await importarDocumento(lote.dados.id, fd);
            resultado = r.ok ? r.dados : falhou(itens[i].arquivo.name, r.erro);
          } catch {
            resultado = falhou(itens[i].arquivo.name, "Falha de conexão ao enviar o arquivo.");
          }
        }
        setItens((a) => a.map((x, j) => (j === i ? { ...x, estado: "pronto", resultado } : x)));
      }
    };
    await Promise.all(Array.from({ length: Math.min(SIMULTANEOS, itens.length) }, trabalhar));
    const c = await concluirImportacao();
    if (c.ok) setSaldo(c.dados.saldo);
    setEtapa("concluido");
    router.refresh();
  }

  return (
    <DialogContent tamanho="lg" onInteractOutside={(e) => processando && e.preventDefault()} onEscapeKeyDown={(e) => processando && e.preventDefault()}>
      <DialogHeader>
        <DialogTitle>Importar documentos</DialogTitle>
        <DialogDescription>
          Envie extratos, comprovantes, fotos ou prints. O sistema lê, cadastra as movimentações e atualiza o saldo.
        </DialogDescription>
      </DialogHeader>
      {etapa === "carregando" && (
        <DialogBody className="flex flex-col gap-3" aria-busy="true">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-10 w-1/2" />
        </DialogBody>
      )}
      {etapa === "configurar" && (
        <Configurar
          estado={estado}
          aoSalvar={(e) => {
            setEstado(e);
            setEtapa("escolher");
          }}
          aoCancelar={estado?.titulares.length ? () => setEtapa("escolher") : aoFechar}
        />
      )}
      {(etapa === "escolher" || etapa === "processando") && (
        <>
          <DialogBody className="flex flex-col gap-4">
            {estado && !estado.disponivel && (
              <p role="alert" className="flex items-start gap-2 rounded-xl border border-alerta/60 bg-alerta-suave p-3 text-sm">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-alerta" aria-hidden />
                A leitura automática ainda não foi configurada no servidor (chave da IA). Os lançamentos podem ser feitos manualmente.
              </p>
            )}
            {etapa === "escolher" && (
              <label
                className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-primary/50 p-6 text-center transition-colors hover:bg-primary/5 focus-within:ring-2 focus-within:ring-ring"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  adicionar(e.dataTransfer.files);
                }}
              >
                <span className="flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground" aria-hidden>
                  <FileUp className="size-5" />
                </span>
                <span className="font-medium">Selecionar arquivos</span>
                <span className="text-xs text-muted-foreground">PDF, JPG, PNG, WEBP, HEIC ou HEIF · até 10 MB cada · vários de uma vez</span>
                <input
                  type="file"
                  multiple
                  accept={ACEITAR}
                  className="sr-only"
                  aria-label="Selecionar arquivos para importar"
                  onChange={(e) => {
                    adicionar(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
            )}
            {itens.length > 0 && (
              <ul className="flex flex-col gap-1.5" aria-label="Arquivos">
                {itens.map((it, i) => (
                  <li key={`${it.arquivo.name}-${i}`} className="flex items-center gap-2 rounded-xl border px-3 py-2 text-sm">
                    <EstadoArquivo item={it} />
                    <span className="min-w-0 flex-1 truncate">{it.arquivo.name}</span>
                    {etapa === "escolher" && (
                      <Button type="button" variant="ghost" size="icon-sm" aria-label={`Retirar ${it.arquivo.name}`} onClick={() => setItens(itens.filter((_, j) => j !== i))}>
                        <X />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {estado && estado.titulares.length > 0 && etapa === "escolher" && (
              <p className="text-xs text-muted-foreground">
                Titular do CJJ: {estado.titulares.join(", ")}.{" "}
                <button type="button" className="font-medium text-foreground underline-offset-2 hover:underline" onClick={() => setEtapa("configurar")}>
                  Alterar
                </button>
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              A leitura de um comprovante não confirma a autenticidade dele junto ao banco. Pagamentos agendados, cancelados ou recusados e linhas de saldo não são lançados.
            </p>
            {erro && (
              <p role="alert" className="rounded-xl border border-destructive/50 bg-perigo-suave p-3 text-sm font-medium">
                {erro}
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={aoFechar} disabled={processando}>
              Cancelar
            </Button>
            <Button type="button" onClick={enviar} carregando={processando} disabled={!itens.length || (estado !== null && !estado.disponivel)}>
              {processando ? "Processando…" : `Enviar ${itens.length > 1 ? `${itens.length} arquivos` : "arquivo"}`}
            </Button>
          </DialogFooter>
        </>
      )}
      {etapa === "concluido" && (
        <Resumo
          resultados={itens.map((i) => i.resultado!).filter(Boolean)}
          saldo={saldo}
          aoFechar={aoFechar}
          aoVerPendencias={aoVerPendencias}
        />
      )}
    </DialogContent>
  );
}

function falhou(nome: string, mensagem: string): ResultadoDocumento {
  return {
    nome,
    status: "erro",
    tipo_documento: null,
    cadastradas: 0,
    duplicidades: 0,
    pendencias: 0,
    ignoradas: 0,
    transferencias_internas: 0,
    total_entradas: "0.00",
    total_saidas: "0.00",
    mensagem,
  };
}

function EstadoArquivo({ item }: { item: Item }) {
  if (item.estado === "fila") return <Paperclip className="size-4 shrink-0 text-muted-foreground" aria-label="Na fila" />;
  if (item.estado === "lendo") return <Loader2 className="size-4 shrink-0 animate-spin text-primary" aria-label="Lendo" />;
  const r = item.resultado!;
  if (r.status === "erro") return <CircleAlert className="size-4 shrink-0 text-destructive" aria-label="Erro" />;
  if (r.status === "duplicado") return <CopyCheck className="size-4 shrink-0 text-muted-foreground" aria-label="Já importado" />;
  if (r.pendencias > 0) return <AlertTriangle className="size-4 shrink-0 text-alerta" aria-label="Com pendências" />;
  return <CheckCircle2 className="size-4 shrink-0 text-sucesso" aria-label="Cadastrado" />;
}

function Resumo({
  resultados,
  saldo,
  aoFechar,
  aoVerPendencias,
}: {
  resultados: ResultadoDocumento[];
  saldo: string | null;
  aoFechar: () => void;
  aoVerPendencias: () => void;
}) {
  const soma = (f: (r: ResultadoDocumento) => number) => resultados.reduce((s, r) => s + f(r), 0);
  const cadastradas = soma((r) => r.cadastradas);
  const entradas = soma((r) => centavosDoBanco(r.total_entradas));
  const saidas = soma((r) => centavosDoBanco(r.total_saidas));
  const duplicidades = soma((r) => r.duplicidades);
  const internas = soma((r) => r.transferencias_internas);
  const pendencias = soma((r) => r.pendencias);
  const erros = resultados.filter((r) => r.status === "erro");
  const { titulo, completa } = mensagemConclusao(resultados);

  return (
    <>
      <DialogBody className="flex flex-col gap-5">
        <div className="flex flex-col items-center gap-3 pt-2 text-center" role="status">
          <span
            className={cn(
              "flex size-14 items-center justify-center rounded-full",
              completa ? "bg-sucesso-suave text-sucesso" : "bg-alerta-suave text-alerta",
            )}
            aria-hidden
          >
            {completa ? <CheckCircle2 className="size-7" /> : <AlertTriangle className="size-7" />}
          </span>
          <p className="text-xl font-semibold">{titulo}</p>
          {!completa && (
            <p className="text-sm text-muted-foreground">
              As movimentações válidas foram cadastradas. O que não pôde ser lido com segurança ficou registrado para correção.
            </p>
          )}
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 rounded-xl border p-4 text-sm sm:grid-cols-3">
          <Linha rotulo="Movimentações cadastradas" valor={String(cadastradas)} />
          <Linha rotulo="Total de entradas" valor={formatarReais(entradas)} classe="text-sucesso" />
          <Linha rotulo="Total de saídas" valor={formatarReais(saidas)} classe="text-destructive" />
          <Linha rotulo="Duplicidades ignoradas" valor={String(duplicidades)} />
          {internas > 0 && <Linha rotulo="Transferências entre contas do CJJ (o saldo não muda)" valor={String(internas)} />}
          {pendencias > 0 && <Linha rotulo="Pendências" valor={String(pendencias)} classe="text-alerta" />}
          {erros.length > 0 && <Linha rotulo="Arquivos com erro" valor={String(erros.length)} classe="text-destructive" />}
          {saldo !== null && <Linha rotulo="Saldo atualizado" valor={formatarReais(centavosDoBanco(saldo))} destaque />}
        </dl>
        {erros.length > 0 && (
          <ul className="flex flex-col gap-1 text-xs">
            {erros.map((r, i) => (
              <li key={i} className="flex gap-1.5">
                <CircleAlert className="mt-0.5 size-3.5 shrink-0 text-destructive" aria-hidden />
                <span className="min-w-0 break-words">
                  <strong className="font-medium">{r.nome}:</strong> {r.mensagem}
                </span>
              </li>
            ))}
          </ul>
        )}
      </DialogBody>
      <DialogFooter>
        {pendencias > 0 && (
          <Button type="button" variant="outline" onClick={aoVerPendencias}>
            <Settings2 /> Ver pendências
          </Button>
        )}
        <Button type="button" onClick={aoFechar}>
          Concluir
        </Button>
      </DialogFooter>
    </>
  );
}

function Linha({ rotulo, valor, classe, destaque }: { rotulo: string; valor: string; classe?: string; destaque?: boolean }) {
  return (
    <div className={cn("flex flex-col gap-0.5", destaque && "col-span-2 sm:col-span-3 border-t pt-2")}>
      <dt className="text-xs text-muted-foreground">{rotulo}</dt>
      <dd className={cn("numeros-tabulares font-semibold", destaque && "text-lg", classe)}>{valor}</dd>
    </div>
  );
}

function Configurar({
  estado,
  aoSalvar,
  aoCancelar,
}: {
  estado: EstadoImportacao | null;
  aoSalvar: (e: EstadoImportacao) => void;
  aoCancelar: () => void;
}) {
  const [texto, setTexto] = React.useState((estado?.titulares ?? []).join("\n"));
  const [exclusiva, setExclusiva] = React.useState(estado?.contaExclusiva ?? true);
  const [erro, setErro] = React.useState<string | null>(null);
  const [salvando, setSalvando] = React.useState(false);
  const [contas, setContas] = React.useState<ContaCjj[]>(estado?.contas ?? []);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    const titulares = texto.split("\n").map((t) => t.trim()).filter(Boolean);
    setSalvando(true);
    const r = await configurarImportacao(titulares, exclusiva);
    setSalvando(false);
    if (!r.ok) return setErro(r.erro);
    aoSalvar({ disponivel: estado?.disponivel ?? false, titulares, contaExclusiva: exclusiva, contas });
  }

  return (
    <form onSubmit={salvar} className="flex min-h-0 flex-1 flex-col">
      <DialogBody className="flex flex-col gap-4">
        <p className="text-sm">
          Antes de importar, informe quem recebe os recursos do CJJ. Pagamentos feitos <strong>para</strong> esse titular viram entradas; pagamentos
          feitos <strong>por</strong> ele viram saídas. O que não envolver o titular fica como pendência.
        </p>
        <Campo id="imp-titulares" rotulo="Nome do titular da conta" obrigatorio ajuda="Um nome por linha, como aparece nos comprovantes (pessoa ou instituição).">
          <Textarea id="imp-titulares" rows={3} value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={1600} aria-describedby="imp-titulares-ajuda" />
        </Campo>
        <ContasCjj contas={contas} aoMudar={setContas} />
        <label className="flex cursor-pointer items-start gap-2 text-sm">
          <Checkbox className="mt-0.5" checked={exclusiva} onCheckedChange={(c) => setExclusiva(c === true)} />
          <span>
            A conta é usada só para o CJJ
            <span className="block text-xs text-muted-foreground">
              Desmarque se a conta também recebe movimentações pessoais: os lançamentos de extratos irão para pendências em vez de serem cadastrados.
            </span>
          </span>
        </label>
        {erro && (
          <p role="alert" className="rounded-xl border border-destructive/50 bg-perigo-suave p-3 text-sm font-medium">
            {erro}
          </p>
        )}
      </DialogBody>
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={aoCancelar}>
          Cancelar
        </Button>
        <Button type="submit" carregando={salvando}>
          Salvar titular
        </Button>
      </DialogFooter>
    </form>
  );
}

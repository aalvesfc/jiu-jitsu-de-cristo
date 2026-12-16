"use client";

import * as React from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { AlertTriangle, Paperclip, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Campo, ariaCampo } from "@/components/ui/field";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { GrupoOpcoes } from "@/components/ui/opcoes";
import { Skeleton } from "@/components/ui/skeleton";
import { useDebounce } from "@/lib/hooks/use-url-params";
import { formatarDataBr, hojeISO, mascararData } from "@/lib/validacao/idade";
import { ACEITAR_COMPROVANTES, DESCRICAO_PADRAO_ENTRADA, FORMAS_ENTRADA, FORMAS_SAIDA, MAX_COMPROVANTES_POR_ENVIO, type FormaPagamento, type TipoMovimentacao } from "../constantes";
import { centavosDoBanco, formatarReais, mascararReais } from "../dinheiro";
import { criarSchemaMovimentacao, type MovimentacaoEntrada } from "../schema";
import { carregarDetalhes, enviarComprovantes, salvarMovimentacao, sugerirNomes } from "../acoes";
import { prepararArquivoEnvio } from "@/lib/arquivos/preparar-envio";

type Aviso = { tipo: "duplicidade"; mensagem: string } | { tipo: "saldo"; saldo: string };

function valoresIniciais(tipo: TipoMovimentacao): MovimentacaoEntrada {
  return {
    nome_pessoa: "",
    valor: "",
    data: formatarDataBr(hojeISO()),
    descricao: tipo === "entrada" ? DESCRICAO_PADRAO_ENTRADA : "",
    forma_pagamento: "",
    observacoes: "",
  };
}

export function ModalMovimentacao({
  aberto,
  tipo,
  movimentacaoId,
  podeAnexar,
  aoFechar,
  aoSalvar,
  preenchimento,
}: {
  aberto: boolean;
  tipo: TipoMovimentacao;
  movimentacaoId: string | null;
  podeAnexar: boolean;
  aoFechar: () => void;
  aoSalvar?: (id: string) => void;
  /** Dados sugeridos (ex.: pendência de importação). */
  preenchimento?: Partial<MovimentacaoEntrada>;
}) {
  return (
    <Dialog open={aberto} onOpenChange={(a) => !a && aoFechar()}>
      {aberto && (
        <FormularioMovimentacao
          key={`${tipo}-${movimentacaoId ?? "novo"}`}
          tipo={tipo}
          movimentacaoId={movimentacaoId}
          podeAnexar={podeAnexar}
          aoFechar={aoFechar}
          aoSalvar={aoSalvar}
          preenchimento={preenchimento}
        />
      )}
    </Dialog>
  );
}

function FormularioMovimentacao({
  tipo,
  movimentacaoId,
  podeAnexar,
  aoFechar,
  aoSalvar,
  preenchimento,
}: {
  tipo: TipoMovimentacao;
  movimentacaoId: string | null;
  podeAnexar: boolean;
  aoFechar: () => void;
  aoSalvar?: (id: string) => void;
  preenchimento?: Partial<MovimentacaoEntrada>;
}) {
  const entrada = tipo === "entrada";
  const edicao = movimentacaoId !== null;
  // Uma chave por abertura do formulário: reenvios repetidos não duplicam o lançamento.
  const [chave] = React.useState(() => crypto.randomUUID());
  const [carregando, setCarregando] = React.useState(edicao);
  const [aviso, setAviso] = React.useState<Aviso | null>(null);
  const [confirmados, setConfirmados] = React.useState<{ duplicidade?: boolean; saldo?: boolean }>({});
  const [arquivos, setArquivos] = React.useState<File[]>([]);
  const [erroGeral, setErroGeral] = React.useState<string | null>(null);
  const [enviando, setEnviando] = React.useState(false);
  const schema = React.useMemo(() => criarSchemaMovimentacao(tipo), [tipo]);

  const form = useForm<MovimentacaoEntrada>({
    resolver: zodResolver(schema),
    defaultValues: { ...valoresIniciais(tipo), ...preenchimento },
    mode: "onTouched",
  });
  const e = (k: keyof MovimentacaoEntrada) => form.formState.errors[k]?.message;

  React.useEffect(() => {
    if (!movimentacaoId) return;
    let ativo = true;
    carregarDetalhes(movimentacaoId).then((r) => {
      if (!ativo) return;
      if (!r.ok) {
        toast.error(r.erro);
        aoFechar();
        return;
      }
      const d = r.dados;
      form.reset({
        nome_pessoa: d.nome_pessoa ?? "",
        valor: formatarReais(centavosDoBanco(d.valor)).replace("R$ ", ""),
        data: formatarDataBr(d.data_movimentacao),
        descricao: d.descricao,
        forma_pagamento: d.forma_pagamento,
        observacoes: d.observacoes ?? "",
      });
      setCarregando(false);
    });
    return () => {
      ativo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- carrega uma vez por abertura
  }, [movimentacaoId]);

  // Sugestões de nomes já usados (sem cadastro de contribuintes).
  const nome = useWatch({ control: form.control, name: "nome_pessoa" });
  const nomeAtrasado = useDebounce(nome, 300);
  const [sugestoes, setSugestoes] = React.useState<string[]>([]);
  React.useEffect(() => {
    let ativo = true;
    if ((nomeAtrasado ?? "").trim().length < 2) return;
    sugerirNomes(nomeAtrasado, tipo).then((s) => ativo && setSugestoes(s));
    return () => {
      ativo = false;
    };
  }, [nomeAtrasado, tipo]);

  async function salvar(valores: MovimentacaoEntrada, conf = confirmados) {
    setErroGeral(null);
    setEnviando(true);
    try {
      const r = await salvarMovimentacao(tipo, movimentacaoId, valores, chave, conf);
      if (!r.ok) {
        setErroGeral(r.erro);
        return;
      }
      if (r.dados.status === "confirmar_duplicidade") {
        setAviso({ tipo: "duplicidade", mensagem: r.dados.mensagem });
        return;
      }
      if (r.dados.status === "confirmar_saldo") {
        setAviso({ tipo: "saldo", saldo: r.dados.saldo });
        return;
      }
      const id = r.dados.id;
      // Um arquivo por envio (limite de tamanho por requisição).
      for (const a of arquivos) {
        const preparado = await prepararArquivoEnvio(a);
        if (!preparado.ok) {
          toast.error(`Lançamento salvo, mas o comprovante não foi anexado: ${preparado.erro}`);
          continue;
        }
        const fd = new FormData();
        fd.append("arquivo", preparado.arquivo);
        const c = await enviarComprovantes(id, fd);
        if (!c.ok) toast.error(`Lançamento salvo, mas ${a.name} não foi anexado: ${c.erro}`);
      }
      toast.success(edicao ? "Movimentação atualizada." : entrada ? "Entrada registrada." : "Saída registrada.");
      aoSalvar?.(id);
      aoFechar();
    } finally {
      setEnviando(false);
    }
  }

  function confirmarAviso() {
    if (!aviso) return;
    const conf = { ...confirmados, [aviso.tipo]: true };
    setConfirmados(conf);
    setAviso(null);
    void form.handleSubmit((v) => salvar(v, conf))();
  }

  function escolherArquivos(lista: FileList | null) {
    if (!lista) return;
    const novos = [...arquivos, ...Array.from(lista)].slice(0, MAX_COMPROVANTES_POR_ENVIO);
    setArquivos(novos);
  }

  const formas = entrada ? FORMAS_ENTRADA : FORMAS_SAIDA;
  const titulo = edicao ? (entrada ? "Editar entrada" : "Editar saída") : entrada ? "Nova entrada" : "Nova saída";

  return (
    <DialogContent tamanho="md">
      <DialogHeader>
        <DialogTitle>{titulo}</DialogTitle>
        <DialogDescription>
          {entrada ? "Contribuição ou doação já recebida." : "Despesa já paga. Não registre contas futuras."}
          {edicao && " A alteração fica registrada no histórico."}
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={form.handleSubmit((v) => salvar(v))} noValidate className="flex min-h-0 flex-1 flex-col">
        <DialogBody className="flex flex-col gap-4">
          {carregando ? (
            <div className="flex flex-col gap-4" aria-busy="true" aria-label="Carregando">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : (
            <>
              <Campo id="fin-nome" rotulo={entrada ? "Nome do contribuinte" : "Destinatário ou fornecedor"} obrigatorio={entrada} erro={e("nome_pessoa")}>
                <Input
                  {...ariaCampo("fin-nome", e("nome_pessoa"))}
                  {...form.register("nome_pessoa")}
                  list="fin-nomes-sugeridos"
                  autoComplete="off"
                  maxLength={150}
                  autoFocus={!edicao}
                />
                <datalist id="fin-nomes-sugeridos">
                  {((nomeAtrasado ?? "").trim().length < 2 ? [] : sugestoes).map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </Campo>
              <div className="grid grid-cols-2 gap-4">
                <Campo id="fin-valor" rotulo="Valor (R$)" obrigatorio erro={e("valor")}>
                  <Controller
                    control={form.control}
                    name="valor"
                    render={({ field }) => (
                      <Input
                        {...ariaCampo("fin-valor", e("valor"))}
                        inputMode="numeric"
                        placeholder="0,00"
                        className="numeros-tabulares"
                        value={field.value}
                        onBlur={field.onBlur}
                        onChange={(ev) => field.onChange(mascararReais(ev.target.value))}
                      />
                    )}
                  />
                </Campo>
                <Campo id="fin-data" rotulo="Data" obrigatorio erro={e("data")} ajuda="Pode ser uma data anterior.">
                  <Controller
                    control={form.control}
                    name="data"
                    render={({ field }) => (
                      <Input
                        {...ariaCampo("fin-data", e("data"), true)}
                        inputMode="numeric"
                        placeholder="DD/MM/AAAA"
                        value={field.value}
                        onBlur={field.onBlur}
                        onChange={(ev) => field.onChange(mascararData(ev.target.value))}
                      />
                    )}
                  />
                </Campo>
              </div>
              <Campo id="fin-descricao" rotulo="Descrição" obrigatorio erro={e("descricao")}>
                <Input {...ariaCampo("fin-descricao", e("descricao"))} {...form.register("descricao")} maxLength={200} />
              </Campo>
              <Campo id="fin-forma" rotulo="Forma de pagamento" obrigatorio erro={e("forma_pagamento")}>
                <Controller
                  control={form.control}
                  name="forma_pagamento"
                  render={({ field }) => (
                    <GrupoOpcoes<FormaPagamento>
                      id="fin-forma"
                      rotuloAcessivel="Forma de pagamento"
                      valor={field.value as FormaPagamento}
                      aoMudar={field.onChange}
                      opcoes={formas}
                      invalido={Boolean(e("forma_pagamento"))}
                      className={entrada ? "" : "grid-cols-2 sm:grid-cols-3"}
                    />
                  )}
                />
              </Campo>
              <Campo id="fin-obs" rotulo="Observações internas" erro={e("observacoes")} ajuda="Não aparecem na prestação de contas.">
                <Textarea {...ariaCampo("fin-obs", e("observacoes"), true)} {...form.register("observacoes")} rows={2} maxLength={1000} />
              </Campo>
              {!edicao && podeAnexar && (
                <div className="flex flex-col gap-2">
                  <span className="text-sm font-medium">
                    Comprovantes <span className="text-xs font-normal text-muted-foreground">(opcional · PDF, JPG, PNG ou WEBP até 10 MB)</span>
                  </span>
                  {arquivos.length > 0 && (
                    <ul className="flex flex-col gap-1.5">
                      {arquivos.map((a, i) => (
                        <li key={`${a.name}-${i}`} className="flex items-center gap-2 rounded-xl border px-3 py-2 text-sm">
                          <Paperclip className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                          <span className="min-w-0 flex-1 truncate">{a.name}</span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Retirar ${a.name}`}
                            onClick={() => setArquivos(arquivos.filter((_, j) => j !== i))}
                          >
                            <X />
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <label className="inline-flex w-fit cursor-pointer items-center gap-2 rounded-full border border-primary/70 px-4 py-2 text-sm font-medium transition-colors hover:bg-primary/10 focus-within:ring-2 focus-within:ring-ring">
                    <Paperclip className="size-4" aria-hidden /> Anexar arquivos
                    <input
                      type="file"
                      multiple
                      accept={ACEITAR_COMPROVANTES}
                      className="sr-only"
                      onChange={(ev) => {
                        escolherArquivos(ev.target.files);
                        ev.target.value = "";
                      }}
                    />
                  </label>
                </div>
              )}
              {aviso && (
                <div role="alert" className="flex flex-col gap-3 rounded-xl border border-alerta/60 bg-alerta-suave p-4 text-sm">
                  <p className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-alerta" aria-hidden />
                    <span>
                      {aviso.tipo === "duplicidade" ? (
                        <>
                          <strong>Possível lançamento repetido.</strong> {aviso.mensagem} Se forem contribuições diferentes, confirme.
                        </>
                      ) : (
                        <>
                          <strong>Saída maior que o saldo disponível</strong> ({aviso.saldo}). O saldo ficará negativo. Deseja registrar mesmo assim?
                        </>
                      )}
                    </span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" size="sm" onClick={confirmarAviso} carregando={enviando}>
                      Registrar mesmo assim
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setAviso(null)}>
                      Revisar
                    </Button>
                  </div>
                </div>
              )}
              {erroGeral && (
                <p role="alert" className="rounded-xl border border-destructive/50 bg-perigo-suave p-3 text-sm font-medium">
                  {erroGeral}
                </p>
              )}
            </>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" carregando={enviando} disabled={carregando || aviso !== null}>
            {edicao ? "Salvar alterações" : entrada ? "Registrar entrada" : "Registrar saída"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

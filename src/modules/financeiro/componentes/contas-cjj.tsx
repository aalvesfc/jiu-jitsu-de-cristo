"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import type { z } from "zod";
import { Landmark, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Campo, ariaCampo } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { desativarContaCjj, estadoImportacao, salvarContaCjj, type ContaCjj } from "../importacao/acoes";
import { LIMITE_CONTAS_CJJ, esquemaContaCjj, type ContaCjjValidada } from "../importacao/contas";

/**
 * Seção "Contas do CJJ" da configuração da importação: lista as contas
 * (mascaradas), adiciona e desativa. Criar e confirmar acontecem em modal.
 */
export function ContasCjj({ contas, aoMudar }: { contas: ContaCjj[]; aoMudar: (c: ContaCjj[]) => void }) {
  const [adicionando, setAdicionando] = React.useState(false);
  const [desativando, setDesativando] = React.useState<ContaCjj | null>(null);
  const cheio = contas.length >= LIMITE_CONTAS_CJJ;

  async function recarregar() {
    const r = await estadoImportacao();
    if (r.ok) aoMudar(r.dados.contas);
    else toast.error(r.erro);
  }

  return (
    <section aria-labelledby="contas-cjj-titulo" className="flex flex-col gap-3 rounded-xl border p-3">
      <div className="flex flex-col gap-1">
        <h3 id="contas-cjj-titulo" className="text-sm font-semibold">
          Contas do CJJ
        </h3>
        <p className="text-xs text-muted-foreground">
          A conta é o principal jeito de o sistema reconhecer o que entra e o que sai: se o dinheiro vai para uma conta do CJJ, é entrada; se sai de
          uma, é saída; se vai de uma conta do CJJ para outra, é só transferência e o saldo não muda. O nome do titular fica como reserva, para
          quando o comprovante não mostra a conta.
        </p>
      </div>
      {contas.length === 0 ? (
        <p className="flex items-center gap-2 rounded-xl bg-muted/40 p-3 text-sm text-muted-foreground">
          <Landmark className="size-4 shrink-0" aria-hidden />
          Nenhuma conta cadastrada. Adicione a conta do CJJ para o sistema reconhecer entradas e saídas com mais segurança.
        </p>
      ) : (
        <ul className="flex flex-col gap-2" aria-label="Contas do CJJ">
          {contas.map((c) => (
            <li key={c.id} className="flex items-center gap-3 rounded-xl border px-3 py-2 text-sm">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground" aria-hidden>
                <Landmark className="size-4" />
              </span>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{c.apelido || c.banco}</span>
                <span className="numeros-tabulares truncate text-xs text-muted-foreground">
                  {c.apelido ? `${c.banco} · ` : ""}
                  {c.bancoCodigo ? `${c.bancoCodigo} · ` : ""}Agência {c.agenciaMascarada} · Conta {c.contaMascarada}
                </span>
              </div>
              <Button type="button" variant="ghost" size="icon-sm" className="text-destructive" aria-label={`Desativar conta ${c.apelido || c.banco} ${c.contaMascarada}`} onClick={() => setDesativando(c)}>
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setAdicionando(true)} disabled={cheio}>
          <Plus /> Adicionar conta
        </Button>
        {cheio && <span className="text-xs text-muted-foreground">Limite de {LIMITE_CONTAS_CJJ} contas ativas. Desative uma para adicionar outra.</span>}
      </div>

      {adicionando && (
        <ModalConta
          aoFechar={() => {
            setAdicionando(false);
            void recarregar();
          }}
          aoSalvar={async () => {
            setAdicionando(false);
            await recarregar();
          }}
        />
      )}
      {desativando && (
        <ModalDesativar
          conta={desativando}
          aoFechar={() => {
            setDesativando(null);
            void recarregar();
          }}
          aoDesativar={async () => {
            setDesativando(null);
            await recarregar();
          }}
        />
      )}
    </section>
  );
}

type EntradaForm = z.input<typeof esquemaContaCjj>;

function ModalConta({ aoFechar, aoSalvar }: { aoFechar: () => void; aoSalvar: () => void | Promise<void> }) {
  const [erro, setErro] = React.useState<string | null>(null);
  const form = useForm<EntradaForm, unknown, ContaCjjValidada>({
    resolver: zodResolver(esquemaContaCjj),
    defaultValues: { apelido: "", bancoNome: "", bancoCodigo: "", agencia: "", conta: "" },
    mode: "onTouched",
  });
  const { errors, isSubmitting } = form.formState;

  const enviar = form.handleSubmit(
    async (valores) => {
      setErro(null);
      const r = await salvarContaCjj({
        apelido: valores.apelido,
        bancoNome: valores.bancoNome,
        bancoCodigo: valores.bancoCodigo ?? undefined,
        agencia: valores.agencia,
        conta: valores.conta,
      });
      if (!r.ok) return setErro(r.erro);
      toast.success("Conta do CJJ adicionada.");
      await aoSalvar();
    },
    (e) => form.setFocus(Object.keys(e)[0] as keyof EntradaForm),
  );

  return (
    <Dialog open onOpenChange={(a) => !a && !isSubmitting && aoFechar()}>
      <DialogContent tamanho="md">
        <form
          noValidate
          onSubmit={(e) => {
            // O modal fica dentro do formulário do titular na árvore do React: não deixa o envio subir.
            e.stopPropagation();
            void enviar(e);
          }}
          className="flex min-h-0 flex-1 flex-col"
        >
          <DialogHeader>
            <DialogTitle>Adicionar conta do CJJ</DialogTitle>
            <DialogDescription>Informe a conta como aparece nos comprovantes. O número completo não volta a ser exibido: só os últimos dígitos.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <Campo id="conta-banco" rotulo="Banco" obrigatorio erro={errors.bancoNome?.message}>
              <Input {...ariaCampo("conta-banco", errors.bancoNome?.message)} placeholder="Ex.: C6 Bank" autoComplete="off" {...form.register("bancoNome")} />
            </Campo>
            <Campo id="conta-codigo" rotulo="Código do banco" erro={errors.bancoCodigo?.message} ajuda="3 dígitos, como 336 para o C6. Pode deixar em branco.">
              <Input {...ariaCampo("conta-codigo", errors.bancoCodigo?.message, true)} inputMode="numeric" maxLength={3} autoComplete="off" {...form.register("bancoCodigo")} />
            </Campo>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Campo id="conta-agencia" rotulo="Agência" obrigatorio erro={errors.agencia?.message}>
                <Input {...ariaCampo("conta-agencia", errors.agencia?.message)} inputMode="numeric" placeholder="0001" autoComplete="off" {...form.register("agencia")} />
              </Campo>
              <Campo id="conta-numero" rotulo="Conta com dígito" obrigatorio erro={errors.conta?.message}>
                <Input {...ariaCampo("conta-numero", errors.conta?.message)} inputMode="numeric" placeholder="1234567-8" autoComplete="off" {...form.register("conta")} />
              </Campo>
            </div>
            <Campo id="conta-apelido" rotulo="Apelido" erro={errors.apelido?.message} ajuda="Só para você reconhecer na lista (ex.: Conta principal).">
              <Input {...ariaCampo("conta-apelido", errors.apelido?.message, true)} maxLength={60} autoComplete="off" {...form.register("apelido")} />
            </Campo>
            {erro && (
              <p role="alert" className="rounded-xl border border-destructive/50 bg-perigo-suave p-3 text-sm font-medium">
                {erro}
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={aoFechar} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" carregando={isSubmitting}>
              {isSubmitting ? "Salvando…" : "Adicionar conta"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ModalDesativar({ conta, aoFechar, aoDesativar }: { conta: ContaCjj; aoFechar: () => void; aoDesativar: () => void | Promise<void> }) {
  const [ocupado, setOcupado] = React.useState(false);
  const [erro, setErro] = React.useState<string | null>(null);

  async function confirmar() {
    setOcupado(true);
    const r = await desativarContaCjj(conta.id);
    setOcupado(false);
    if (!r.ok) return setErro(r.erro);
    toast.success("Conta desativada.");
    await aoDesativar();
  }

  return (
    <Dialog open onOpenChange={(a) => !a && !ocupado && aoFechar()}>
      <DialogContent tamanho="sm">
        <DialogHeader>
          <DialogTitle>Desativar conta</DialogTitle>
          <DialogDescription>
            {conta.apelido || conta.banco} (conta {conta.contaMascarada}) deixa de ser usada para reconhecer entradas e saídas nos próximos envios. Nada
            do que já foi lançado muda, e a conta não é apagada.
          </DialogDescription>
        </DialogHeader>
        {erro && (
          <DialogBody>
            <p role="alert" className="rounded-xl border border-destructive/50 bg-perigo-suave p-3 text-sm font-medium">
              {erro}
            </p>
          </DialogBody>
        )}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={aoFechar} disabled={ocupado}>
            Voltar
          </Button>
          <Button type="button" variant="destructive" onClick={confirmar} carregando={ocupado}>
            Desativar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

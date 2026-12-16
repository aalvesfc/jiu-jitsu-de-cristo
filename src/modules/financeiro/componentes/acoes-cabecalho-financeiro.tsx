"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { FileText, FileUp, History, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Campo } from "@/components/ui/field";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { dataBrParaISO, formatarDataBr, hojeISO, mascararData } from "@/lib/validacao/idade";
import type { TipoMovimentacao } from "../constantes";
import { ModalMovimentacao } from "./modal-movimentacao";
import { ModalImportacao } from "./modal-importacao";
import { ModalHistoricoImportacoes, type AbaHistorico } from "./modal-historico-importacoes";

export function AcoesCabecalhoFinanceiro({ permissoes }: { permissoes: string[] }) {
  const router = useRouter();
  const [novo, setNovo] = React.useState<TipoMovimentacao | null>(null);
  const [prestacao, setPrestacao] = React.useState(false);
  const [importar, setImportar] = React.useState(false);
  const pode = (p: string) => permissoes.includes(p);
  // Histórico de importações abre por ?importacoes=pendencias|importacoes (link do aviso de pendências).
  const params = useSearchParams();
  const caminho = usePathname();
  const abaParam = params.get("importacoes");
  const historico: AbaHistorico | null = abaParam === "pendencias" || abaParam === "importacoes" ? abaParam : null;
  function abrirHistorico(aba: AbaHistorico | null) {
    const n = new URLSearchParams(params.toString());
    if (aba) n.set("importacoes", aba);
    else n.delete("importacoes");
    const qs = n.toString();
    router.replace(qs ? `${caminho}?${qs}` : caminho, { scroll: false });
  }
  return (
    <>
      <Button variant="ghost" size="icon" className="sm:w-auto sm:px-4" aria-label="Importações" onClick={() => abrirHistorico("importacoes")}>
        <History /> <span className="hidden sm:inline">Importações</span>
      </Button>
      {pode("financeiro.relatorio") && (
        <Button variant="outline" size="icon" className="sm:w-auto sm:px-5" aria-label="Prestação de contas" onClick={() => setPrestacao(true)}>
          <FileText /> <span className="hidden sm:inline">Prestação de contas</span>
        </Button>
      )}
      {pode("financeiro.importar") && (
        <Button variant="outline" aria-label="Importar documentos" className="px-4 sm:px-5" onClick={() => setImportar(true)}>
          <FileUp /> <span className="sm:hidden">Importar</span>
          <span className="hidden sm:inline">Importar documentos</span>
        </Button>
      )}
      {pode("financeiro.saidas") && (
        <Button variant="secondary" aria-label="Nova saída" className="px-4 sm:px-5" onClick={() => setNovo("saida")}>
          <Minus /> <span className="sm:hidden">Saída</span>
          <span className="hidden sm:inline">Nova saída</span>
        </Button>
      )}
      {pode("financeiro.entradas") && (
        <Button aria-label="Nova entrada" className="px-4 sm:px-5" onClick={() => setNovo("entrada")}>
          <Plus /> <span className="sm:hidden">Entrada</span>
          <span className="hidden sm:inline">Nova entrada</span>
        </Button>
      )}
      <ModalMovimentacao
        aberto={novo !== null}
        tipo={novo ?? "entrada"}
        movimentacaoId={null}
        podeAnexar={pode("financeiro.comprovantes")}
        aoFechar={() => setNovo(null)}
        aoSalvar={() => router.refresh()}
      />
      <ModalImportacao
        aberto={importar}
        aoFechar={() => setImportar(false)}
        aoVerPendencias={() => {
          setImportar(false);
          abrirHistorico("pendencias");
        }}
      />
      <ModalHistoricoImportacoes aba={historico} podeResolver={pode("financeiro.importar")} aoFechar={() => abrirHistorico(null)} />
      <Dialog open={prestacao} onOpenChange={setPrestacao}>
        {prestacao && <ModalPrestacao aoFechar={() => setPrestacao(false)} />}
      </Dialog>
    </>
  );
}

function ModalPrestacao({ aoFechar }: { aoFechar: () => void }) {
  const hoje = hojeISO();
  const [todo, setTodo] = React.useState(false);
  const [de, setDe] = React.useState(formatarDataBr(`${hoje.slice(0, 8)}01`));
  const [ate, setAte] = React.useState(formatarDataBr(hoje));
  const [nomes, setNomes] = React.useState(false);
  const [erro, setErro] = React.useState<string | null>(null);
  const [gerando, setGerando] = React.useState(false);

  async function gerar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    const p = new URLSearchParams();
    if (todo) p.set("todo", "1");
    else {
      const isoDe = dataBrParaISO(de);
      const isoAte = dataBrParaISO(ate);
      if (!isoDe || !isoAte) return setErro("Informe as datas no formato DD/MM/AAAA.");
      if (isoDe > isoAte) return setErro("A data inicial deve ser anterior à final.");
      p.set("de", isoDe);
      p.set("ate", isoAte);
    }
    if (nomes) p.set("nomes", "1");
    setGerando(true);
    try {
      const r = await fetch(`/api/financeiro/prestacao?${p.toString()}`);
      if (!r.ok) return setErro((await r.text()) || "Não foi possível gerar o relatório.");
      const blob = await r.blob();
      const nome = /filename="([^"]+)"/.exec(r.headers.get("content-disposition") ?? "")?.[1] ?? "prestacao-de-contas.pdf";
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = nome;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      toast.success("Relatório gerado.");
      aoFechar();
    } catch {
      setErro("Não foi possível gerar o relatório. Verifique a conexão.");
    } finally {
      setGerando(false);
    }
  }

  return (
    <DialogContent tamanho="sm">
      <DialogHeader>
        <DialogTitle>Prestação de contas</DialogTitle>
        <DialogDescription>Relatório em PDF com o resumo, as entradas e as saídas confirmadas do período.</DialogDescription>
      </DialogHeader>
      <form onSubmit={gerar} className="flex min-h-0 flex-1 flex-col">
        <DialogBody className="flex flex-col gap-4">
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <Checkbox checked={todo} onCheckedChange={(c) => setTodo(c === true)} />
            Todo o período
          </label>
          {!todo && (
            <div className="grid grid-cols-2 gap-4">
              <Campo id="pc-de" rotulo="Data inicial" obrigatorio>
                <Input id="pc-de" inputMode="numeric" placeholder="DD/MM/AAAA" value={de} onChange={(e) => setDe(mascararData(e.target.value))} />
              </Campo>
              <Campo id="pc-ate" rotulo="Data final" obrigatorio>
                <Input id="pc-ate" inputMode="numeric" placeholder="DD/MM/AAAA" value={ate} onChange={(e) => setAte(mascararData(e.target.value))} />
              </Campo>
            </div>
          )}
          <label className="flex cursor-pointer items-start gap-2 text-sm">
            <Checkbox className="mt-0.5" checked={nomes} onCheckedChange={(c) => setNomes(c === true)} />
            <span>
              Mostrar o nome dos contribuintes
              <span className="block text-xs text-muted-foreground">Desmarcado, o relatório lista só data, descrição e valor das entradas.</span>
            </span>
          </label>
          <p className="text-xs text-muted-foreground">
            O relatório não inclui observações internas, comprovantes, documentos, telefones nem dados bancários.
          </p>
          {erro && (
            <p role="alert" className="rounded-xl border border-destructive/50 bg-perigo-suave p-3 text-sm font-medium">
              {erro}
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" carregando={gerando}>
            <FileText /> Gerar relatório PDF
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

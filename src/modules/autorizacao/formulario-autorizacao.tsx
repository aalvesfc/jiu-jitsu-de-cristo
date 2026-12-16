"use client";

import * as React from "react";
import { CheckCircle2, FileText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Campo, ariaCampo } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { mascararCpf, cpfValido } from "@/lib/validacao/cpf";
import { confirmarAutorizacao } from "./acoes";

export type DocAutorizacao = {
  codigo: string;
  nome: string;
  obrigatorio: boolean;
  titulo: string;
  conteudo: string;
  versao: number;
};

export function FormularioAutorizacao({
  token,
  documentos,
  responsavelNome,
}: {
  token: string;
  documentos: DocAutorizacao[];
  responsavelNome: string;
}) {
  const [nome, setNome] = React.useState(responsavelNome);
  const [cpf, setCpf] = React.useState("");
  const [aceites, setAceites] = React.useState<string[]>([]);
  const [usoImagem, setUsoImagem] = React.useState(false);
  const [erros, setErros] = React.useState<Record<string, string>>({});
  const [enviando, setEnviando] = React.useState(false);
  const [concluido, setConcluido] = React.useState(false);

  const obrigatorios = documentos.filter((d) => d.obrigatorio);
  const opcional = documentos.find((d) => !d.obrigatorio);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (enviando) return;
    const novos: Record<string, string> = {};
    if (nome.trim().split(/\s+/).length < 2) novos.nome = "Informe seu nome completo.";
    if (!cpfValido(cpf)) novos.cpf = "CPF inválido.";
    if (obrigatorios.some((d) => !aceites.includes(d.codigo))) novos.aceites = "Confirme todos os documentos obrigatórios.";
    setErros(novos);
    if (Object.keys(novos).length) return;
    setEnviando(true);
    try {
      const r = await confirmarAutorizacao({ token, nome, cpf, aceites, uso_imagem: usoImagem });
      if (r.ok) setConcluido(true);
      else toast.error(r.erro);
    } catch {
      toast.error("Sem conexão. Tente novamente.");
    } finally {
      setEnviando(false);
    }
  }

  if (concluido) {
    return (
      <div className="flex flex-col items-center gap-4 py-8 text-center">
        <div className="flex size-14 items-center justify-center rounded-full bg-sucesso-suave text-sucesso">
          <CheckCircle2 className="size-7" aria-hidden />
        </div>
        <h2 className="text-xl font-semibold">Autorização confirmada</h2>
        <p className="max-w-sm text-sm text-muted-foreground">
          Obrigado. A equipe do CJJ foi notificada e dará sequência à inscrição.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Campo id="aut-nome" rotulo="Seu nome completo" obrigatorio erro={erros.nome} className="sm:col-span-2">
          <Input {...ariaCampo("aut-nome", erros.nome)} value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" />
        </Campo>
        <Campo id="aut-cpf" rotulo="Seu CPF" obrigatorio erro={erros.cpf} ajuda="Usado para confirmar sua identidade como responsável.">
          <Input
            {...ariaCampo("aut-cpf", erros.cpf, true)}
            inputMode="numeric"
            placeholder="000.000.000-00"
            value={cpf}
            onChange={(e) => setCpf(mascararCpf(e.target.value))}
          />
        </Campo>
      </div>

      <div className="flex flex-col gap-3">
        {obrigatorios.map((d) => (
          <div key={d.codigo} className="flex flex-col gap-2">
            <details className="rounded-lg border bg-background/60">
              <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
                <FileText className="size-4 text-muted-foreground" aria-hidden />
                <span className="flex-1">{d.nome}</span>
                <span className="text-xs text-muted-foreground">versão {d.versao}</span>
              </summary>
              <div className="max-h-64 overflow-y-auto border-t px-4 py-3 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
                {d.conteudo}
              </div>
            </details>
            <label className="flex items-start gap-3 px-1 text-sm">
              <Checkbox
                className="mt-0.5"
                checked={aceites.includes(d.codigo)}
                onCheckedChange={(v) =>
                  setAceites((a) => (v === true ? [...a, d.codigo] : a.filter((c) => c !== d.codigo)))
                }
                aria-label={`Li e aceito: ${d.nome}`}
              />
              <span>
                Li e aceito: <strong className="font-medium">{d.nome}</strong>
              </span>
            </label>
          </div>
        ))}
        {erros.aceites && (
          <p role="alert" className="text-xs font-medium text-destructive">
            {erros.aceites}
          </p>
        )}
      </div>

      {opcional && (
        <div className="flex flex-col gap-2 border-t pt-5">
          <details className="rounded-lg border bg-background/60">
            <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
              <FileText className="size-4 text-muted-foreground" aria-hidden />
              <span className="flex-1">{opcional.nome}</span>
            </summary>
            <div className="max-h-64 overflow-y-auto border-t px-4 py-3 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
              {opcional.conteudo}
            </div>
          </details>
          <label className="flex items-start gap-3 px-1 text-sm">
            <Checkbox className="mt-0.5" checked={usoImagem} onCheckedChange={(v) => setUsoImagem(v === true)} aria-label="Autorizo o uso de imagem" />
            <span>
              Autorizo o uso de imagem do menor. <span className="text-muted-foreground">Opcional.</span>
            </span>
          </label>
        </div>
      )}

      <Button type="submit" size="lg" carregando={enviando}>
        Confirmar autorização
      </Button>
    </form>
  );
}

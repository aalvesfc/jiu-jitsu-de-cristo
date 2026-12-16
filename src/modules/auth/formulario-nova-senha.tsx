"use client";

import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Campo, ariaCampo } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { redefinirSenha } from "./acoes";

export function FormularioNovaSenha({ convite }: { convite?: boolean }) {
  const [senha, setSenha] = React.useState("");
  const [confirmacao, setConfirmacao] = React.useState("");
  const [erro, setErro] = React.useState<string | null>(null);
  const [ok, setOk] = React.useState(false);
  const [pendente, iniciar] = React.useTransition();

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    iniciar(async () => {
      const r = await redefinirSenha({ senha, confirmacao });
      if (r.ok) setOk(true);
      else setErro(r.erro);
    });
  }

  if (ok) {
    return (
      <div className="flex flex-col gap-6">
        <Alert variant="sucesso">
          <AlertDescription className="mt-0 text-foreground">Senha definida com sucesso.</AlertDescription>
        </Alert>
        <Button asChild size="lg">
          <Link href="/admin">Ir para o painel</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold">{convite ? "Criar sua senha" : "Nova senha"}</h1>
        <p className="text-sm text-muted-foreground">Use pelo menos 10 caracteres, com letras e números.</p>
      </div>
      {erro && (
        <Alert variant="perigo">
          <AlertDescription className="mt-0 text-foreground">{erro}</AlertDescription>
        </Alert>
      )}
      <form onSubmit={enviar} className="flex flex-col gap-5" noValidate>
        <Campo id="nova-senha" rotulo="Nova senha" obrigatorio>
          <Input {...ariaCampo("nova-senha")} type="password" autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} />
        </Campo>
        <Campo id="nova-senha-conf" rotulo="Confirme a senha" obrigatorio>
          <Input {...ariaCampo("nova-senha-conf")} type="password" autoComplete="new-password" value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} />
        </Campo>
        <Button type="submit" size="lg" carregando={pendente}>
          Salvar senha
        </Button>
      </form>
    </div>
  );
}

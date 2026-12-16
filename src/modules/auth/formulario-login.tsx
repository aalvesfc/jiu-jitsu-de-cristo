"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Campo, ariaCampo } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Logo } from "@/components/marca/marca";
import { entrar, solicitarRecuperacao } from "./acoes";

export function FormularioLogin() {
  const params = useSearchParams();
  const [modo, setModo] = React.useState<"entrar" | "recuperar">("entrar");
  const [email, setEmail] = React.useState("");
  const [senha, setSenha] = React.useState("");
  const [verSenha, setVerSenha] = React.useState(false);
  const [erro, setErro] = React.useState<string | null>(
    params.get("erro") === "link" ? "O link expirou ou já foi usado. Solicite um novo." : null,
  );
  const [mensagem, setMensagem] = React.useState<string | null>(null);
  const [pendente, iniciar] = React.useTransition();

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setMensagem(null);
    iniciar(async () => {
      if (modo === "entrar") {
        const r = await entrar({ email, senha, proximo: params.get("proximo") ?? undefined });
        if (r && !r.ok) setErro(r.erro);
      } else {
        const r = await solicitarRecuperacao({ email });
        if (r.ok) setMensagem(r.mensagem ?? null);
        else setErro(r.erro);
      }
    });
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        <div className="lg:hidden">
          <Logo tamanho={56} />
        </div>
        <div className="flex flex-col gap-1.5">
          <h1 className="text-2xl font-semibold">{modo === "entrar" ? "Entrar" : "Recuperar senha"}</h1>
          <p className="text-sm text-muted-foreground">
            {modo === "entrar"
              ? "Acesse o painel administrativo do Jiu-Jitsu de Cristo."
              : "Informe seu e-mail para receber o link de redefinição."}
          </p>
        </div>
      </div>

      {erro && (
        <Alert variant="perigo">
          <AlertDescription className="mt-0 text-foreground">{erro}</AlertDescription>
        </Alert>
      )}
      {mensagem && (
        <Alert variant="sucesso">
          <Mail />
          <AlertDescription className="mt-0 text-foreground">{mensagem}</AlertDescription>
        </Alert>
      )}

      <form onSubmit={enviar} className="flex flex-col gap-5" noValidate>
        <Campo id="login-email" rotulo="E-mail" obrigatorio>
          <Input
            {...ariaCampo("login-email")}
            type="email"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Campo>
        {modo === "entrar" && (
          <Campo id="login-senha" rotulo="Senha" obrigatorio>
            <div className="relative">
              <Input
                {...ariaCampo("login-senha")}
                type={verSenha ? "text" : "password"}
                autoComplete="current-password"
                required
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                className="pr-11"
              />
              <button
                type="button"
                onClick={() => setVerSenha((v) => !v)}
                className="absolute top-1/2 right-1 flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:outline-none"
                aria-label={verSenha ? "Ocultar senha" : "Mostrar senha"}
              >
                {verSenha ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </Campo>
        )}
        <Button type="submit" size="lg" carregando={pendente}>
          {modo === "entrar" ? "Entrar" : "Enviar link"}
        </Button>
      </form>

      <div className="text-center text-sm">
        {modo === "entrar" ? (
          <button type="button" className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline" onClick={() => { setModo("recuperar"); setErro(null); }}>
            Esqueci minha senha
          </button>
        ) : (
          <button type="button" className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground" onClick={() => { setModo("entrar"); setErro(null); setMensagem(null); }}>
            <ArrowLeft className="size-4" /> Voltar para o login
          </button>
        )}
      </div>
    </div>
  );
}

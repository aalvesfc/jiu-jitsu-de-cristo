"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { KeyRound, Monitor, Moon, Pencil, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Campo } from "@/components/ui/field";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { mascararTelefone } from "@/lib/validacao/telefone";
import { alterarMinhaSenha, salvarMeuPerfil } from "./acoes";

export function ModalMeuPerfil({ nome, telefone }: { nome: string; telefone: string }) {
  const router = useRouter();
  const [aberto, setAberto] = React.useState(false);
  const [v, setV] = React.useState({ nome, telefone });
  const [erro, setErro] = React.useState<string | null>(null);
  const [pendente, iniciar] = React.useTransition();
  return (
    <Dialog
      open={aberto}
      onOpenChange={(o) => {
        setAberto(o);
        if (o) {
          setV({ nome, telefone });
          setErro(null);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <Pencil /> Editar
        </Button>
      </DialogTrigger>
      <DialogContent tamanho="sm">
        <DialogHeader>
          <DialogTitle>Meus dados</DialogTitle>
          <DialogDescription>O e-mail de acesso é alterado pelo administrador.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            iniciar(async () => {
              const r = await salvarMeuPerfil(v);
              if (!r.ok) return setErro(r.erro);
              toast.success(r.mensagem ?? "Salvo.");
              setAberto(false);
              router.refresh();
            });
          }}
        >
          <DialogBody className="flex flex-col gap-4">
            <Campo id="mp-nome" rotulo="Nome" obrigatorio>
              <Input id="mp-nome" value={v.nome} onChange={(e) => setV((a) => ({ ...a, nome: e.target.value }))} maxLength={120} required />
            </Campo>
            <Campo id="mp-tel" rotulo="Telefone / WhatsApp">
              <Input
                id="mp-tel"
                inputMode="tel"
                value={v.telefone}
                onChange={(e) => setV((a) => ({ ...a, telefone: mascararTelefone(e.target.value) }))}
              />
            </Campo>
            {erro && (
              <Alert variant="perigo">
                <AlertDescription>{erro}</AlertDescription>
              </Alert>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="submit" carregando={pendente}>
              Salvar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ModalTrocarSenha() {
  const [aberto, setAberto] = React.useState(false);
  const [v, setV] = React.useState({ atual: "", senha: "", confirmacao: "" });
  const [erro, setErro] = React.useState<string | null>(null);
  const [pendente, iniciar] = React.useTransition();
  return (
    <Dialog
      open={aberto}
      onOpenChange={(o) => {
        setAberto(o);
        setV({ atual: "", senha: "", confirmacao: "" });
        setErro(null);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <KeyRound /> Alterar senha
        </Button>
      </DialogTrigger>
      <DialogContent tamanho="sm">
        <DialogHeader>
          <DialogTitle>Alterar senha</DialogTitle>
          <DialogDescription>Pelo menos 10 caracteres, com letras e números.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            iniciar(async () => {
              const r = await alterarMinhaSenha(v);
              if (!r.ok) return setErro(r.erro);
              toast.success(r.mensagem ?? "Senha alterada.");
              setAberto(false);
            });
          }}
        >
          <DialogBody className="flex flex-col gap-4">
            <Campo id="ts-atual" rotulo="Senha atual" obrigatorio>
              <Input
                id="ts-atual"
                type="password"
                autoComplete="current-password"
                value={v.atual}
                onChange={(e) => setV((a) => ({ ...a, atual: e.target.value }))}
                required
              />
            </Campo>
            <Campo id="ts-nova" rotulo="Nova senha" obrigatorio>
              <Input
                id="ts-nova"
                type="password"
                autoComplete="new-password"
                value={v.senha}
                onChange={(e) => setV((a) => ({ ...a, senha: e.target.value }))}
                required
              />
            </Campo>
            <Campo id="ts-conf" rotulo="Confirme a nova senha" obrigatorio>
              <Input
                id="ts-conf"
                type="password"
                autoComplete="new-password"
                value={v.confirmacao}
                onChange={(e) => setV((a) => ({ ...a, confirmacao: e.target.value }))}
                required
              />
            </Campo>
            {erro && (
              <Alert variant="perigo">
                <AlertDescription>{erro}</AlertDescription>
              </Alert>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="submit" carregando={pendente}>
              Alterar senha
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const TEMAS = [
  { valor: "light", rotulo: "Claro", icone: Sun },
  { valor: "dark", rotulo: "Escuro", icone: Moon },
  { valor: "system", rotulo: "Do sistema", icone: Monitor },
] as const;

export function SeletorTema() {
  const { theme, setTheme } = useTheme();
  // O tema só é conhecido no navegador: no servidor nenhum botão aparece marcado.
  const montado = React.useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const atual = montado ? (theme ?? "system") : null;
  return (
    <div role="radiogroup" aria-label="Tema" className="grid grid-cols-3 gap-2 sm:max-w-md">
      {TEMAS.map((t) => {
        const ativo = atual === t.valor;
        return (
          <button
            key={t.valor}
            type="button"
            role="radio"
            aria-checked={ativo}
            onClick={() => setTheme(t.valor)}
            className={cn(
              "flex flex-col items-center gap-2 rounded-lg border p-4 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/30",
              ativo ? "border-foreground bg-accent" : "hover:bg-accent/60",
            )}
          >
            <t.icone className="size-5" aria-hidden />
            {t.rotulo}
          </button>
        );
      })}
    </div>
  );
}

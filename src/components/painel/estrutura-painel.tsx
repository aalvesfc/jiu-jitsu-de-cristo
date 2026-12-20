"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useFormStatus } from "react-dom";
import {
  ChevronsLeft,
  ChevronsRight,
  GraduationCap,
  Wallet,
  LayoutDashboard,
  LogOut,
  Settings,
  UserRound,
  Users,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Logo } from "@/components/marca/marca";
import { Girador } from "@/components/carregamento/carregando";
import { iniciarCarregamento } from "@/components/carregamento/barra-navegacao";
import { cn } from "@/lib/utils";
import { sair } from "@/modules/auth/acoes";

type ItemMenu = { href: string; rotulo: string; icone: React.ElementType; exato?: boolean };

const TITULOS: [RegExp, string][] = [
  [/^\/admin\/alunos\/[^/]+$/, "Perfil do aluno"],
  [/^\/admin\/alunos$/, "Alunos"],
  [/^\/admin\/professores\/[^/]+$/, "Perfil do professor"],
  [/^\/admin\/professores$/, "Professores"],
  [/^\/admin\/financeiro$/, "Financeiro"],
  [/^\/admin\/configuracoes$/, "Configurações"],
  [/^\/admin\/perfil$/, "Meu perfil"],
  [/^\/admin$/, "Dashboard"],
];

export function EstruturaPainel({
  usuario,
  mostrarConfiguracoes,
  mostrarProfessores = false,
  mostrarFinanceiro = false,
  recolhidoInicial,
  children,
}: {
  usuario: { nome: string; email: string };
  mostrarConfiguracoes: boolean;
  mostrarProfessores?: boolean;
  mostrarFinanceiro?: boolean;
  recolhidoInicial: boolean;
  children: React.ReactNode;
}) {
  const caminho = usePathname();
  const [recolhido, setRecolhido] = React.useState(recolhidoInicial);

  const itens: ItemMenu[] = [
    { href: "/admin", rotulo: "Dashboard", icone: LayoutDashboard, exato: true },
    { href: "/admin/alunos", rotulo: "Alunos", icone: Users },
    ...(mostrarProfessores ? [{ href: "/admin/professores", rotulo: "Professores", icone: GraduationCap }] : []),
    ...(mostrarFinanceiro ? [{ href: "/admin/financeiro", rotulo: "Financeiro", icone: Wallet }] : []),
    ...(mostrarConfiguracoes ? [{ href: "/admin/configuracoes", rotulo: "Configurações", icone: Settings }] : []),
  ];
  const titulo = TITULOS.find(([re]) => re.test(caminho))?.[1] ?? "Painel";

  function alternar() {
    const novo = !recolhido;
    setRecolhido(novo);
    document.cookie = `cjj_menu=${novo ? "recolhido" : "aberto"}; path=/; max-age=31536000; samesite=lax`;
  }

  const itensInferiores: ItemMenu[] = [...itens, { href: "/admin/perfil", rotulo: "Perfil", icone: UserRound }];

  return (
    <div className="flex min-h-dvh">
      {/* Menu lateral (desktop): cartão flutuante que acompanha o tema. */}
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 p-3 pr-0 transition-[width] duration-200 lg:block",
          recolhido ? "w-[92px]" : "w-[272px]",
        )}
        aria-label="Menu principal"
      >
        <div className="relative flex h-full flex-col rounded-3xl border border-sidebar-border bg-sidebar text-sidebar-foreground shadow-[0_1px_3px_rgba(0,0,0,0.06),0_8px_24px_rgba(0,0,0,0.04)]">
          <ConteudoMenu itens={itens} caminho={caminho} recolhido={recolhido} usuario={usuario} alternar={alternar} />
          <button
            type="button"
            onClick={alternar}
            className="absolute top-24 -right-3.5 z-10 flex size-7 -translate-y-1/2 items-center justify-center rounded-full border border-sidebar-border bg-sidebar text-sidebar-muted shadow-sm transition-colors hover:border-sidebar-ativo hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
            aria-label={recolhido ? "Expandir menu" : "Recolher menu"}
            aria-expanded={!recolhido}
          >
            {recolhido ? <ChevronsRight className="size-3.5" /> : <ChevronsLeft className="size-3.5" />}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-[calc(4rem+env(safe-area-inset-top))] items-center pt-[env(safe-area-inset-top)] gap-3 border-b bg-background/90 px-4 backdrop-blur sm:px-6 lg:hidden">
          <Link href="/admin" className="shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring/30 lg:hidden" aria-label="Ir para o Dashboard">
            <Logo tamanho={34} />
          </Link>
          <span className="truncate text-base font-medium">{titulo}</span>
          <div className="ml-auto">
            <DropdownMenu>
              <DropdownMenuTrigger
                className="flex items-center gap-2 rounded-full p-0.5 outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                aria-label="Menu do perfil"
              >
                <Avatar nome={usuario.nome || usuario.email} className="size-9" />
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-60">
                <DropdownMenuLabel className="flex flex-col gap-0.5">
                  <span className="truncate text-sm font-medium text-foreground">{usuario.nome || "Usuário"}</span>
                  <span className="truncate font-normal">{usuario.email}</span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/admin/perfil">
                    <UserRound /> Meu perfil
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => {
                    iniciarCarregamento();
                    void sair();
                  }}
                >
                  <LogOut /> Sair
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 pt-6 pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:py-8">{children}</main>
        <NavegacaoInferior itens={itensInferiores} caminho={caminho} />
      </div>
    </div>
  );
}

function ConteudoMenu({
  itens,
  caminho,
  recolhido,
  usuario,
  alternar,
}: {
  itens: ItemMenu[];
  caminho: string;
  recolhido: boolean;
  usuario: { nome: string; email: string };
  alternar: () => void;
}) {
  return (
    <>
      {/* A logo recolhe e expande o menu (o Dashboard fica no primeiro item). */}
      <button
        type="button"
        onClick={alternar}
        className={cn(
          "flex h-24 w-full cursor-pointer items-center gap-3 rounded-t-3xl px-5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-inset",
          recolhido && "justify-center px-0",
        )}
        aria-label={`Jiu-Jitsu de Cristo — ${recolhido ? "abrir" : "fechar"} o menu lateral`}
        aria-expanded={!recolhido}
        title={recolhido ? "Abrir menu" : "Fechar menu"}
      >
        <Logo tamanho={recolhido ? 44 : 56} />
        {!recolhido && (
          <span className="titulo-display text-lg leading-tight font-semibold text-sidebar-foreground" aria-hidden>
            Jiu-Jitsu
            <br />
            de Cristo
          </span>
        )}
      </button>
      <nav className={cn("flex flex-1 flex-col gap-1.5 px-3", recolhido && "gap-2.5")} aria-label="Navegação do painel">
        {!recolhido && <span className="rotulo-secao px-4 pb-2 text-[0.65rem] text-sidebar-muted">Menu</span>}
        {itens.map((item) => {
          const ativo = item.exato ? caminho === item.href : caminho.startsWith(item.href);
          const link = (
            <Link
              key={item.href}
              href={item.href}
              aria-current={ativo ? "page" : undefined}
              className={cn(
                "group flex items-center text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
                recolhido
                  ? "mx-auto size-11 justify-center rounded-full"
                  : "h-12 gap-3 rounded-full pr-4 pl-1.5",
                ativo
                  ? "bg-sidebar-ativo text-sidebar-ativo-foreground"
                  : "text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-foreground",
                recolhido && !ativo && "border border-sidebar-border hover:border-transparent",
              )}
            >
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-full transition-colors",
                  recolhido
                    ? ""
                    : ativo
                      ? "bg-sidebar-ativo-foreground text-sidebar-ativo"
                      : "border border-sidebar-border group-hover:border-transparent",
                )}
                aria-hidden
              >
                <item.icone className="size-4" />
              </span>
              {recolhido ? <span className="sr-only">{item.rotulo}</span> : item.rotulo}
            </Link>
          );
          return recolhido ? (
            <Tooltip key={item.href}>
              <TooltipTrigger asChild>{link}</TooltipTrigger>
              <TooltipContent side="right">{item.rotulo}</TooltipContent>
            </Tooltip>
          ) : (
            link
          );
        })}
      </nav>
      <div className="p-3">
        <div className={cn("flex items-center gap-2 rounded-2xl bg-sidebar-accent p-2", recolhido && "flex-col")}>
          <Link
            href="/admin/perfil"
            className={cn(
              "flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
              recolhido && "justify-center",
            )}
            aria-label="Meu perfil"
          >
            <Avatar nome={usuario.nome || usuario.email} className="size-9 shrink-0 bg-sidebar-ativo text-sidebar-ativo-foreground ring-0" />
            {!recolhido && (
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="truncate font-medium">{usuario.nome || "Meu perfil"}</span>
                <span className="truncate text-xs text-sidebar-muted">{usuario.email}</span>
              </span>
            )}
          </Link>
          <form action={sair}>
            <BotaoSair />
          </form>
        </div>
      </div>
    </>
  );
}

/** Botão de sair do menu: troca o ícone pelo girador enquanto encerra a sessão. */
function BotaoSair() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending || undefined}
      className="flex size-9 items-center justify-center rounded-full text-sidebar-muted transition-colors outline-none hover:bg-sidebar hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring/40 disabled:pointer-events-none"
      aria-label="Sair"
      title="Sair"
    >
      {pending ? <Girador className="size-4" /> : <LogOut className="size-4" aria-hidden />}
    </button>
  );
}

/** Navegação inferior (celular e tablet): ícone em círculo, o ativo preenchido em sálvia. */
function NavegacaoInferior({ itens, caminho }: { itens: ItemMenu[]; caminho: string }) {
  return (
    <nav
      aria-label="Navegação inferior"
      className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:hidden"
    >
      <ul className="mx-auto flex max-w-md items-center justify-around rounded-full border border-sidebar-border bg-sidebar px-2 py-2 text-sidebar-foreground shadow-[0_8px_28px_rgba(0,0,0,0.16)]">
        {itens.map((item) => {
          const ativo = item.exato ? caminho === item.href : caminho.startsWith(item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={ativo ? "page" : undefined}
                className={cn(
                  "flex h-12 items-center gap-2 rounded-full px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
                  ativo ? "bg-sidebar-ativo text-sidebar-ativo-foreground" : "text-sidebar-muted hover:text-sidebar-foreground",
                )}
              >
                <span
                  className={cn(
                    "flex size-8 items-center justify-center rounded-full",
                    !ativo && "border border-sidebar-muted/40",
                  )}
                  aria-hidden
                >
                  <item.icone className="size-4" />
                </span>
                <span className={cn(ativo ? "max-sm:sr-only sm:inline" : "sr-only")}>{item.rotulo}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

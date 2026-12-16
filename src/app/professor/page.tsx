import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarClock, Hourglass, LayoutDashboard } from "lucide-react";
import { obterSessao, tem } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FaixaBarra, type FaixaVisual } from "@/components/marca/faixa";
import { formatarDataBr } from "@/lib/validacao/idade";
import { formatarTelefone } from "@/lib/validacao/telefone";
import { ModalTrocarSenha, SeletorTema } from "@/modules/perfil/componentes";
import { DIAS_SEMANA, formatarHora } from "@/modules/professores/constantes";

export const metadata: Metadata = { title: "Área do professor" };

type MeuCadastro = {
  id: string;
  academia: string;
  codigo: string;
  nome: string;
  apelido: string | null;
  email: string | null;
  whatsapp: string;
  funcao: string;
  data_entrada: string | null;
  graus: number;
  faixa: FaixaVisual | null;
  modalidades: string[];
  disponibilidade: { dia: number; inicio: string; fim: string }[];
};

function Item({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-xs text-muted-foreground">{rotulo}</dt>
      <dd className="text-sm font-medium break-words">{children || "—"}</dd>
    </div>
  );
}

export default async function AreaProfessor() {
  const sessao = await obterSessao();
  if (!sessao) redirect("/sem-acesso");
  const painel = tem(sessao, "painel.acessar");
  if (!tem(sessao, "portal_professor.acessar")) redirect(painel ? "/admin" : "/sem-acesso");

  const supabase = await criarClienteServidor();
  // Somente o próprio cadastro (a função do banco nunca devolve outro professor).
  const { data } = await supabase.rpc("professor_meu_cadastro");
  const eu = data as MeuCadastro | null;

  if (!eu) {
    return (
      <Alert variant="alerta">
        <div>
          <AlertTitle>Cadastro de professor indisponível</AlertTitle>
          <AlertDescription>Seu acesso de professor não está ativo. Fale com a coordenação do CJJ.</AlertDescription>
        </div>
      </Alert>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <p className="rotulo-secao text-[0.7rem] text-muted-foreground">{eu.academia}</p>
          <h1 className="titulo-display text-3xl">Olá, {eu.apelido || eu.nome.split(" ")[0]}.</h1>
          <p className="text-sm text-muted-foreground">Bem-vindo à área do professor.</p>
        </div>
        {painel && (
          <Button asChild variant="outline">
            <Link href="/admin">
              <LayoutDashboard /> Painel administrativo
            </Link>
          </Button>
        )}
      </div>

      <Alert>
        <Hourglass />
        <div>
          <AlertTitle>Novidades em breve</AlertTitle>
          <AlertDescription>
            Turmas, frequência, planejamento de aulas e avaliações dos alunos serão liberados aqui nas próximas fases.
          </AlertDescription>
        </div>
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle>Meu cadastro</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {eu.faixa && (
            <span className="inline-flex items-center gap-3 text-sm font-medium">
              <FaixaBarra faixa={eu.faixa} graus={eu.graus} altura={16} className="w-24" />
              {eu.faixa.nome} · {eu.graus} grau{eu.graus === 1 ? "" : "s"}
            </span>
          )}
          <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            <Item rotulo="Nome">{eu.nome}</Item>
            <Item rotulo="Código">
              <span className="font-mono">{eu.codigo}</span>
            </Item>
            <Item rotulo="Função">{eu.funcao}</Item>
            <Item rotulo="Na equipe desde">{eu.data_entrada ? formatarDataBr(eu.data_entrada) : null}</Item>
            <Item rotulo="WhatsApp">{formatarTelefone(eu.whatsapp)}</Item>
            <Item rotulo="E-mail">{eu.email}</Item>
          </dl>
          {eu.modalidades.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {eu.modalidades.map((m) => (
                <Badge key={m} variant="outline">
                  {m}
                </Badge>
              ))}
            </div>
          )}
          <p className="text-xs text-muted-foreground">Para corrigir algum dado, fale com a coordenação do CJJ.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarClock className="size-4" aria-hidden /> Minha disponibilidade
          </CardTitle>
        </CardHeader>
        <CardContent>
          {eu.disponibilidade.length ? (
            <ul className="flex flex-col divide-y">
              {DIAS_SEMANA.filter((d) => eu.disponibilidade.some((x) => x.dia === d.valor)).map((d) => (
                <li key={d.valor} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span>{d.rotulo}</span>
                  <span className="numeros-tabulares text-right text-muted-foreground">
                    {eu.disponibilidade
                      .filter((x) => x.dia === d.valor)
                      .map((x) => `${formatarHora(x.inicio)}–${formatarHora(x.fim)}`)
                      .join(", ")}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Nenhum horário informado.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Segurança e aparência</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5 pb-5">
          <div>
            <ModalTrocarSenha />
          </div>
          <SeletorTema />
        </CardContent>
      </Card>
    </div>
  );
}

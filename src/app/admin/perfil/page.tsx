import type { Metadata } from "next";
import { exigirPainel } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { formatarTelefone } from "@/lib/validacao/telefone";
import { CabecalhoPagina } from "@/components/painel/cabecalho-pagina";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ModalMeuPerfil, ModalTrocarSenha, SeletorTema } from "@/modules/perfil/componentes";

export const metadata: Metadata = { title: "Meu perfil" };

export default async function MeuPerfil() {
  const sessao = await exigirPainel();
  const supabase = await criarClienteServidor();
  const [{ data: perfil }, { data: funcoes }] = await Promise.all([
    supabase.from("perfis").select("nome, telefone").eq("id", sessao.usuario.id).single(),
    supabase
      .from("usuarios_funcoes")
      .select("funcoes(nome)")
      .eq("usuario_id", sessao.usuario.id)
      .eq("academia_id", sessao.academia.id)
      .eq("ativo", true),
  ]);
  const nomesFuncoes = ((funcoes ?? []) as unknown as { funcoes: { nome: string } | null }[])
    .map((f) => f.funcoes?.nome)
    .filter(Boolean) as string[];
  const telefone = perfil?.telefone ? formatarTelefone(perfil.telefone) : "";

  return (
    <>
      <CabecalhoPagina titulo="Meu perfil" trilha={[{ rotulo: "Painel", href: "/admin" }, { rotulo: "Meu perfil" }]} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-start justify-between gap-4">
            <div className="flex min-w-0 items-center gap-4">
              <Avatar nome={sessao.usuario.nome} className="size-14 text-lg" />
              <div className="flex min-w-0 flex-col gap-1">
                <CardTitle className="truncate">{sessao.usuario.nome}</CardTitle>
                <CardDescription className="truncate">{sessao.usuario.email}</CardDescription>
                <div className="flex flex-wrap gap-1">
                  {nomesFuncoes.map((n) => (
                    <Badge key={n} variant="neutro">
                      {n}
                    </Badge>
                  ))}
                </div>
              </div>
            </div>
            <ModalMeuPerfil nome={perfil?.nome ?? sessao.usuario.nome} telefone={telefone} />
          </CardHeader>
          <CardContent>
            <dl className="flex flex-col gap-3 text-sm">
              <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-4">
                <dt className="text-muted-foreground sm:w-36">Telefone</dt>
                <dd>{telefone || <span className="text-muted-foreground">—</span>}</dd>
              </div>
              <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-4">
                <dt className="text-muted-foreground sm:w-36">Academia</dt>
                <dd>{sessao.academia.nome}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Aparência</CardTitle>
              <CardDescription>Tema do painel neste navegador.</CardDescription>
            </CardHeader>
            <CardContent>
              <SeletorTema />
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex-row items-center justify-between gap-4 pb-5">
              <div>
                <CardTitle>Segurança</CardTitle>
                <CardDescription>Senha de acesso ao painel.</CardDescription>
              </div>
              <ModalTrocarSenha />
            </CardHeader>
          </Card>
        </div>
      </div>
    </>
  );
}

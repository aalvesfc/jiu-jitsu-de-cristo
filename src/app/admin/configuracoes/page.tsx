import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AlertTriangle, CheckCircle2, Lock } from "lucide-react";
import { exigirPainel, tem } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { objetoJson } from "@/lib/supabase/tipos";
import { formatarDataHora } from "@/lib/validacao/idade";
import { formatarTelefone } from "@/lib/validacao/telefone";
import { CabecalhoPagina } from "@/components/painel/cabecalho-pagina";
import { AbasLink } from "@/components/painel/abas-link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { FaixaBarra } from "@/components/marca/faixa";
import {
  BotaoAprovarVersao,
  BotaoReenviarConvite,
  ModalAcademia,
  ModalAcesso,
  ModalConvite,
  ModalFaixa,
  ModalFormulario,
  ModalTexto,
  ModalVersao,
  ROTULOS_CAMPOS_OPCIONAIS,
  type CamposOpcionais,
  type FaixaConfig,
  type FuncaoRef,
  type PermissaoRef,
  type UsuarioEquipe,
} from "@/modules/configuracoes/componentes";

export const metadata: Metadata = { title: "Configurações" };

type Versao = {
  id: string;
  versao: number;
  titulo: string;
  conteudo: string;
  status: "rascunho" | "aprovado" | "arquivado";
  provisorio: boolean;
  aprovado_em: string | null;
  criado_em: string;
};
type Documento = {
  id: string;
  codigo: string;
  nome: string;
  descricao: string | null;
  obrigatorio: boolean;
  aplica_a: "todos" | "menores";
  documentos_legais_versoes: Versao[];
};

function Linha({ rotulo, valor }: { rotulo: string; valor: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-4">
      <dt className="text-sm text-muted-foreground sm:w-44 sm:shrink-0">{rotulo}</dt>
      <dd className="text-sm break-words">{valor || <span className="text-muted-foreground">—</span>}</dd>
    </div>
  );
}

const MARCA_PROVISORIO = /TEXTO PROVISÓRIO|\[PROVISÓRIO/i;

export default async function Configuracoes({ searchParams }: PageProps<"/admin/configuracoes">) {
  const sessao = await exigirPainel();
  const podeConfig = tem(sessao, "configuracoes.gerenciar");
  const podeDocs = tem(sessao, "documentos_legais.gerenciar");
  const podeAprovar = tem(sessao, "documentos_legais.aprovar");
  const podeUsuarios = tem(sessao, "usuarios.gerenciar");

  const abas = [
    ...(podeConfig
      ? [
          { id: "academia", rotulo: "Academia" },
          { id: "formulario", rotulo: "Formulário público" },
        ]
      : []),
    ...(podeDocs ? [{ id: "documentos", rotulo: "Documentos legais" }] : []),
    ...(podeConfig ? [{ id: "faixas", rotulo: "Faixas" }] : []),
    ...(podeUsuarios ? [{ id: "usuarios", rotulo: "Usuários e acessos" }] : []),
  ];
  if (abas.length === 0) redirect("/admin");

  const sp = await searchParams;
  const pedida = typeof sp.aba === "string" ? sp.aba : abas[0].id;
  const aba = abas.some((a) => a.id === pedida) ? pedida : abas[0].id;
  const supabase = await criarClienteServidor();
  const academiaId = sessao.academia.id;

  return (
    <>
      <CabecalhoPagina
        titulo="Configurações"
        descricao="Dados da academia, cadastro público, documentos, faixas e acessos da equipe."
        trilha={[{ rotulo: "Painel", href: "/admin" }, { rotulo: "Configurações" }]}
      />
      <AbasLink abas={abas} atual={aba} base="/admin/configuracoes" />

      {(aba === "academia" || aba === "formulario") && (
        <SecaoAcademia aba={aba} academiaId={academiaId} supabase={supabase} />
      )}
      {aba === "documentos" && <SecaoDocumentos academiaId={academiaId} supabase={supabase} podeAprovar={podeAprovar} />}
      {aba === "faixas" && <SecaoFaixas academiaId={academiaId} supabase={supabase} />}
      {aba === "usuarios" && <SecaoUsuarios academiaId={academiaId} supabase={supabase} usuarioAtual={sessao.usuario.id} />}
    </>
  );
}

type Cliente = Awaited<ReturnType<typeof criarClienteServidor>>;

async function SecaoAcademia({ aba, academiaId, supabase }: { aba: string; academiaId: string; supabase: Cliente }) {
  const [{ data: academia }, { data: cfg }] = await Promise.all([
    supabase.from("academias").select("nome, nome_abreviado, sigla_matricula, proxima_matricula").eq("id", academiaId).single(),
    supabase.from("configuracoes_academia").select("*").eq("academia_id", academiaId).single(),
  ]);
  if (!academia || !cfg) return <p role="alert">Não foi possível carregar as configurações.</p>;

  if (aba === "academia") {
    const endereco = [
      [cfg.logradouro, cfg.numero].filter(Boolean).join(", "),
      cfg.complemento,
      cfg.bairro,
      [cfg.cidade, cfg.estado].filter(Boolean).join(" — "),
    ]
      .filter(Boolean)
      .join(" · ");
    return (
      <Card>
        <CardHeader className="flex-row items-start justify-between gap-4">
          <div>
            <CardTitle>Dados da academia</CardTitle>
            <CardDescription>Usados no painel, nos relatórios e nos documentos.</CardDescription>
          </div>
          <ModalAcademia
            valores={{
              nome: academia.nome,
              nome_abreviado: academia.nome_abreviado,
              telefone: cfg.telefone ? formatarTelefone(cfg.telefone) : "",
              email: cfg.email ?? "",
              cep: cfg.cep ? `${cfg.cep.slice(0, 5)}-${cfg.cep.slice(5)}` : "",
              logradouro: cfg.logradouro ?? "",
              numero: cfg.numero ?? "",
              complemento: cfg.complemento ?? "",
              bairro: cfg.bairro ?? "",
              cidade: cfg.cidade ?? "",
              estado: cfg.estado ?? "",
            }}
          />
        </CardHeader>
        <CardContent>
          <dl className="flex flex-col gap-3">
            <Linha rotulo="Nome" valor={academia.nome} />
            <Linha rotulo="Nome abreviado" valor={academia.nome_abreviado} />
            <Linha rotulo="Telefone / WhatsApp" valor={cfg.telefone ? formatarTelefone(cfg.telefone) : null} />
            <Linha rotulo="E-mail" valor={cfg.email} />
            <Linha rotulo="Endereço" valor={endereco} />
            <Linha
              rotulo="Matrícula"
              valor={`${academia.sigla_matricula}-${String(academia.proxima_matricula).padStart(6, "0")} será a próxima`}
            />
            <Linha rotulo="Logo" valor="Logo oficial do CJJ, fixa no sistema (não é alterada pelo painel)" />
          </dl>
        </CardContent>
      </Card>
    );
  }

  const campos = { sexo: true, cpf: true, email: true, endereco: true, peso_altura: true, ...objetoJson(cfg.campos_opcionais) } as CamposOpcionais;
  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-4">
        <div>
          <CardTitle>Formulário público</CardTitle>
          <CardDescription>O link /cadastro não exige login. Novos cadastros entram como pendentes.</CardDescription>
        </div>
        <ModalFormulario
          valores={{
            inscricoes_abertas: cfg.inscricoes_abertas,
            mensagem_boas_vindas: cfg.mensagem_boas_vindas ?? "",
            mensagem_confirmacao: cfg.mensagem_confirmacao ?? "",
            campos_opcionais: campos,
          }}
        />
      </CardHeader>
      <CardContent>
        <dl className="flex flex-col gap-3">
          <Linha
            rotulo="Inscrições"
            valor={cfg.inscricoes_abertas ? <Badge variant="sucesso">Abertas</Badge> : <Badge variant="neutro">Fechadas</Badge>}
          />
          <Linha rotulo="Boas-vindas" valor={cfg.mensagem_boas_vindas} />
          <Linha rotulo="Confirmação" valor={cfg.mensagem_confirmacao} />
          <Linha
            rotulo="Campos opcionais"
            valor={(Object.keys(ROTULOS_CAMPOS_OPCIONAIS) as (keyof CamposOpcionais)[])
              .filter((k) => campos[k])
              .map((k) => ROTULOS_CAMPOS_OPCIONAIS[k])
              .join(", ")}
          />
          <Linha rotulo="Última alteração" valor={formatarDataHora(cfg.atualizado_em)} />
        </dl>
      </CardContent>
    </Card>
  );
}

async function SecaoDocumentos({ academiaId, supabase, podeAprovar }: { academiaId: string; supabase: Cliente; podeAprovar: boolean }) {
  const { data } = await supabase
    .from("documentos_legais")
    .select(
      "id, codigo, nome, descricao, obrigatorio, aplica_a, documentos_legais_versoes(id, versao, titulo, conteudo, status, provisorio, aprovado_em, criado_em)",
    )
    .eq("academia_id", academiaId)
    .eq("ativo", true)
    .order("ordem");
  const docs = (data ?? []) as Documento[];
  const pendentes = docs.filter((d) => d.obrigatorio && !d.documentos_legais_versoes.some((v) => v.status === "aprovado"));

  return (
    <div className="flex flex-col gap-4">
      {pendentes.length > 0 ? (
        <Alert variant="alerta">
          <AlertTriangle />
          <AlertTitle>O formulário público não pode ir para produção</AlertTitle>
          <AlertDescription>
            Sem versão aprovada: {pendentes.map((d) => d.nome).join(", ")}. Os textos atuais são provisórios e precisam de
            revisão jurídica antes da aprovação.
          </AlertDescription>
        </Alert>
      ) : (
        <Alert variant="sucesso">
          <CheckCircle2 />
          <AlertTitle>Todos os documentos obrigatórios têm versão aprovada</AlertTitle>
        </Alert>
      )}
      {docs.map((d) => {
        const versoes = [...d.documentos_legais_versoes].sort((a, b) => b.versao - a.versao);
        const aprovada = versoes.find((v) => v.status === "aprovado");
        const rascunho = versoes.find((v) => v.status === "rascunho");
        const maisRecente = versoes[0];
        return (
          <Card key={d.id}>
            <CardHeader className="flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex flex-col gap-1.5">
                <CardTitle className="flex flex-wrap items-center gap-2">
                  {d.nome}
                  {d.obrigatorio ? <Badge variant="neutro">Obrigatório</Badge> : <Badge variant="outline">Opcional</Badge>}
                  {d.aplica_a === "menores" && <Badge variant="info">Somente menores</Badge>}
                </CardTitle>
                {d.descricao && <CardDescription>{d.descricao}</CardDescription>}
              </div>
              {!rascunho && (
                <ModalVersao
                  documentoId={d.id}
                  documentoNome={d.nome}
                  base={maisRecente ? { titulo: maisRecente.titulo, conteudo: maisRecente.conteudo } : undefined}
                />
              )}
            </CardHeader>
            <CardContent>
              <ul className="flex flex-col divide-y rounded-lg border">
                {versoes.map((v) => {
                  const provisorio = MARCA_PROVISORIO.test(v.conteudo);
                  return (
                    <li key={v.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 flex-col gap-1">
                        <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                          v{v.versao} · {v.titulo}
                          {v.status === "aprovado" && <Badge variant="sucesso">Vigente</Badge>}
                          {v.status === "rascunho" && <Badge variant="alerta">Rascunho</Badge>}
                          {v.status === "arquivado" && <Badge variant="neutro">Arquivada</Badge>}
                          {v.status === "rascunho" && provisorio && <Badge variant="perigo">Texto provisório</Badge>}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {v.status === "aprovado" || v.status === "arquivado"
                            ? `Aprovada em ${formatarDataHora(v.aprovado_em)}`
                            : `Criada em ${formatarDataHora(v.criado_em)}`}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        <ModalTexto titulo={`${d.nome} — v${v.versao}`} conteudo={v.conteudo} />
                        {v.status === "rascunho" && (
                          <>
                            <ModalVersao
                              documentoId={d.id}
                              documentoNome={d.nome}
                              rascunho={{ id: v.id, titulo: v.titulo, conteudo: v.conteudo, versao: v.versao }}
                            />
                            {podeAprovar && <BotaoAprovarVersao versaoId={v.id} versao={v.versao} provisorio={provisorio} />}
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
              {!aprovada && (
                <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                  <Lock className="size-3.5" aria-hidden /> Sem versão aprovada.
                  {d.obrigatorio ? " Bloqueia o cadastro público em produção." : ""}
                </p>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

async function SecaoFaixas({ academiaId, supabase }: { academiaId: string; supabase: Cliente }) {
  const { data } = await supabase
    .from("faixas")
    .select("id, nome, categoria, ordem, cor_principal, cor_secundaria, padrao, cor_ponteira, max_graus, ativa")
    .eq("academia_id", academiaId)
    .order("ordem");
  const faixas = (data ?? []) as (FaixaConfig & { ordem: number })[];
  const grupos = [
    { id: "adulta", titulo: "Faixas adultas" },
    { id: "infantil", titulo: "Faixas infantis" },
  ];
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {grupos.map((g) => (
        <Card key={g.id}>
          <CardHeader>
            <CardTitle>{g.titulo}</CardTitle>
            <CardDescription>Limite de graus e disponibilidade no cadastro.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y">
              {faixas
                .filter((f) => f.categoria === g.id)
                .map((f) => (
                  <li key={f.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <FaixaBarra faixa={f} graus={f.max_graus} className="w-20 shrink-0" altura={12} />
                      <span className="flex min-w-0 flex-col">
                        <span className={f.ativa ? "truncate text-sm font-medium" : "truncate text-sm text-muted-foreground line-through"}>
                          {f.nome}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {f.max_graus === 0 ? "Sem graus" : `Até ${f.max_graus} grau${f.max_graus > 1 ? "s" : ""}`}
                          {!f.ativa && " · inativa"}
                        </span>
                      </span>
                    </div>
                    <ModalFaixa faixa={f} />
                  </li>
                ))}
            </ul>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

async function SecaoUsuarios({ academiaId, supabase, usuarioAtual }: { academiaId: string; supabase: Cliente; usuarioAtual: string }) {
  const [usuarios, funcoes, permissoes] = await Promise.all([
    supabase.rpc("usuarios_da_academia", { p_academia_id: academiaId }),
    supabase.from("funcoes").select("codigo, nome, descricao, ordem, funcoes_permissoes(permissoes(codigo))").order("ordem"),
    supabase.from("permissoes").select("codigo, nome, descricao, modulo, sensivel, ordem").eq("disponivel", true).order("ordem"),
  ]);
  const listaFuncoes: FuncaoRef[] = (funcoes.data ?? []).map((f) => ({
    codigo: f.codigo,
    nome: f.nome,
    descricao: f.descricao,
    permissoes: ((f.funcoes_permissoes ?? []) as unknown as { permissoes: { codigo: string } | null }[])
      .map((fp) => fp.permissoes?.codigo)
      .filter((c): c is string => Boolean(c)),
  }));
  const nomeFuncao = new Map(listaFuncoes.map((f) => [f.codigo, f.nome]));
  const lista = (usuarios.data ?? []) as UsuarioEquipe[];

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-4">
        <div>
          <CardTitle>Usuários e acessos</CardTitle>
          <CardDescription>Quem acessa o painel e o que cada pessoa pode fazer.</CardDescription>
        </div>
        <ModalConvite funcoes={listaFuncoes} />
      </CardHeader>
      <CardContent>
        {usuarios.error ? (
          <p role="alert" className="text-sm">
            Não foi possível carregar os usuários.
          </p>
        ) : (
          <ul className="flex flex-col divide-y">
            {lista.map((u) => {
              const ativo = u.ativo && u.funcoes.length > 0;
              return (
                <li key={u.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar nome={u.nome || u.email} className="size-9" />
                    <div className="flex min-w-0 flex-col">
                      <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                        <span className="truncate">{u.nome || "Sem nome"}</span>
                        {u.id === usuarioAtual && <Badge variant="outline">Você</Badge>}
                        {!ativo && <Badge variant="neutro">Inativo</Badge>}
                        {ativo && !u.ultimo_acesso && <Badge variant="alerta">Ainda não acessou</Badge>}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">{u.email}</span>
                      <span className="text-xs text-muted-foreground">
                        {u.funcoes.map((c) => nomeFuncao.get(c) ?? c).join(", ") || "Sem função"}
                        {(u.permissoes_extras.length > 0 || u.permissoes_revogadas.length > 0) && " · com ajustes individuais"}
                        {u.ultimo_acesso && ` · último acesso ${formatarDataHora(u.ultimo_acesso)}`}
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1 self-end sm:self-auto">
                    {ativo && !u.ultimo_acesso && <BotaoReenviarConvite usuarioId={u.id} />}
                    <ModalAcesso
                      usuario={u}
                      funcoes={listaFuncoes}
                      permissoes={(permissoes.data ?? []) as PermissaoRef[]}
                      proprio={u.id === usuarioAtual}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

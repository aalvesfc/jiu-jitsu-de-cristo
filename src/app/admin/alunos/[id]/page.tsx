import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  CalendarDays,
  FilePenLine,
  FileText,
  HeartPulse,
  History,
  Phone,
  ShieldAlert,
  ShieldCheck,
  StickyNote,
} from "lucide-react";
import { exigirPainel, tem } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { CabecalhoPagina, EstadoVazio } from "@/components/painel/cabecalho-pagina";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FaixaBarra, FaixaRotulo } from "@/components/marca/faixa";
import { formatarDataBr, formatarDataHora } from "@/lib/validacao/idade";
import { formatarTelefone, linkWhatsApp } from "@/lib/validacao/telefone";
import { ocultarCpf, mascararCpf } from "@/lib/validacao/cpf";
import { mascararCep } from "@/lib/validacao/cep";
import { carregarPerfil } from "@/modules/alunos/perfil-dados";
import { SituacaoBadge } from "@/modules/alunos/componentes/situacao-badge";
import { CANAIS, ORIGENS, SEXOS, TEMPOS_EXPERIENCIA, rotulo } from "@/modules/alunos/constantes";
import {
  AbrirArquivo,
  AcoesPerfil,
  AutorizacaoResponsavel,
  BotaoAnonimizar,
  BotaoConcluirCorrecao,
  BotaoDescartarDuplicidade,
  BotaoDesvincular,
  BotaoRevogarAceite,
  EnviarArquivo,
  FotoAluno,
  GerenciarResponsavel,
  NovaObservacao,
  RemoverArquivo,
} from "@/modules/alunos/componentes/perfil/ilhas";

export const metadata: Metadata = { title: "Perfil do aluno" };

const FORMAS: Record<string, string> = {
  formulario_publico: "Formulário público",
  link_responsavel: "Link enviado ao responsável",
  presencial: "Presencial",
  cadastro_administrativo: "Cadastro pela equipe",
};

function Item({ rotulo: r, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-xs text-muted-foreground">{r}</dt>
      <dd className="text-sm font-medium break-words">{children || "—"}</dd>
    </div>
  );
}

function Grade({ children, className }: { children: React.ReactNode; className?: string }) {
  return <dl className={cn("grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3", className)}>{children}</dl>;
}

export default async function PerfilAlunoPagina({ params, searchParams }: PageProps<"/admin/alunos/[id]">) {
  const sessao = await exigirPainel();
  if (!tem(sessao, "alunos.ver")) notFound();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const sp = await searchParams;
  const podeSaude = tem(sessao, "alunos.saude.ver");
  const podeDocs = tem(sessao, "alunos.documentos.ver");

  const abas = [
    { id: "visao", rotulo: "Visão geral" },
    { id: "pessoais", rotulo: "Dados pessoais" },
    { id: "esportivo", rotulo: "Perfil esportivo" },
    ...(podeSaude ? [{ id: "saude", rotulo: "Saúde e emergência" }] : []),
    { id: "responsaveis", rotulo: "Responsáveis" },
    ...(podeDocs ? [{ id: "documentos", rotulo: "Documentos" }] : []),
    { id: "historico", rotulo: "Histórico" },
  ];
  const abaPedida = typeof sp.aba === "string" ? sp.aba : "visao";
  const aba = abas.some((a) => a.id === abaPedida) ? abaPedida : "visao";

  const dados = await carregarPerfil(sessao, id, aba);
  if (!dados) notFound();
  const { aluno, responsaveis, autorizacao } = dados;
  const esp = aluno.esportivo;
  const faixaAtual = esp?.faixa_validada ?? esp?.faixa_declarada ?? null;
  const grausAtuais = esp?.faixa_validada ? (esp.graus_validados ?? 0) : (esp?.graus_declarados ?? 0);
  const principal = responsaveis[0];
  const primeiroNome = aluno.nome.split(" ")[0];
  const whatsapp = aluno.whatsapp_contato
    ? linkWhatsApp(aluno.whatsapp_contato, `Olá, ${primeiroNome}! Aqui é a equipe do CJJ — Jiu-Jitsu de Cristo.`)
    : null;
  const podeEditar = tem(sessao, "alunos.editar") && !aluno.anonimizado_em;
  const end = aluno.endereco;
  // A mesma pessoa também pode ser professor (vínculo explícito feito pela equipe).
  const comoProfessor = tem(sessao, "professores.ver")
    ? (await (await criarClienteServidor()).from("professores").select("id, codigo").eq("aluno_id", aluno.id).maybeSingle()).data
    : null;

  return (
    <>
      <CabecalhoPagina
        trilha={[{ rotulo: "Painel", href: "/admin" }, { rotulo: "Alunos", href: "/admin/alunos" }, { rotulo: aluno.nome }]}
        className="mb-4 sm:mb-4"
      />

      {/* Cabeçalho do aluno */}
      <section className="mb-6 flex flex-col gap-5 rounded-2xl border bg-card p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-4 sm:items-center sm:gap-5">
          <FotoAluno alunoId={aluno.id} nome={aluno.nome} url={aluno.fotoUrl} podeEditar={podeEditar} />
          <div className="flex min-w-0 flex-col gap-2">
            <h1 className="text-2xl leading-tight font-semibold sm:text-3xl">{aluno.nome}</h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
              <span className="font-mono text-xs">{aluno.matricula ?? "Sem matrícula"}</span>
              <span>{aluno.idade} anos{aluno.menor && " · menor"}</span>
              {aluno.data_entrada && (
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="size-3.5" aria-hidden /> Entrada em {formatarDataBr(aluno.data_entrada)}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <SituacaoBadge situacao={aluno.situacao} />
              {faixaAtual && (
                <span className="inline-flex items-center gap-2 text-sm">
                  <FaixaBarra faixa={faixaAtual} graus={grausAtuais} />
                  {faixaAtual.nome} · {grausAtuais} grau{grausAtuais === 1 ? "" : "s"}
                  {!esp?.faixa_validada && <Badge variant="neutro">declarada</Badge>}
                </span>
              )}
            </div>
          </div>
        </div>
        {!aluno.anonimizado_em && (
          <AcoesPerfil
            aluno={{
              id: aluno.id,
              nome: aluno.nome,
              situacao: aluno.situacao,
              matricula: aluno.matricula,
              whatsapp_contato: aluno.whatsapp_contato,
              menor_idade: aluno.menor,
              duplicidade_status: aluno.duplicidade_status,
              autorizacao_responsavel: aluno.autorizacao_responsavel,
            }}
            permissoes={sessao.permissoes}
            whatsapp={whatsapp}
          />
        )}
      </section>

      {/* Pendências da análise */}
      <div className="mb-6 flex flex-col gap-3">
        {comoProfessor && (
          <p className="text-sm text-muted-foreground">
            Também faz parte da equipe técnica:{" "}
            <Link href={`/admin/professores/${comoProfessor.id}`} className="font-medium text-foreground underline">
              {comoProfessor.codigo}
            </Link>
          </p>
        )}
        {aluno.duplicidade_status === "suspeita" && (
          <Alert variant="alerta">
            <AlertTriangle />
            <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <AlertTitle>Possível cadastro duplicado</AlertTitle>
                <AlertDescription>
                  Há outro cadastro com CPF, nome e nascimento ou WhatsApp parecidos.{" "}
                  {aluno.duplicado_de && (
                    <Link href={`/admin/alunos/${aluno.duplicado_de}`} className="font-medium text-foreground underline">
                      Ver cadastro semelhante
                    </Link>
                  )}
                </AlertDescription>
              </div>
              {tem(sessao, "alunos.aprovar") && <BotaoDescartarDuplicidade alunoId={aluno.id} />}
            </div>
          </Alert>
        )}
        {aluno.correcao_solicitada && (
          <Alert variant="info">
            <FilePenLine />
            <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <AlertTitle>Correção solicitada</AlertTitle>
                <AlertDescription>{aluno.correcao_motivo}</AlertDescription>
              </div>
              {podeEditar && <BotaoConcluirCorrecao alunoId={aluno.id} />}
            </div>
          </Alert>
        )}
        {aluno.menor && aluno.autorizacao_responsavel === "pendente" && (
          <Alert variant="alerta">
            <ShieldAlert />
            <div>
              <AlertTitle>Autorização do responsável pendente</AlertTitle>
              <AlertDescription>
                A inscrição só pode ser aprovada após a confirmação do responsável legal.{" "}
                {aba !== "responsaveis" && (
                  <Link href={`/admin/alunos/${aluno.id}?aba=responsaveis`} className="font-medium text-foreground underline">
                    Enviar link de autorização
                  </Link>
                )}
              </AlertDescription>
            </div>
          </Alert>
        )}
        {aluno.situacao_motivo && ["suspenso", "rejeitado", "inativo", "arquivado"].includes(aluno.situacao) && (
          <Alert>
            <div>
              <AlertTitle>Motivo da situação atual</AlertTitle>
              <AlertDescription>{aluno.situacao_motivo}</AlertDescription>
            </div>
          </Alert>
        )}
      </div>

      {/* Abas */}
      <nav aria-label="Seções do perfil" className="-mx-1 mb-6  flex gap-2 overflow-x-auto px-1 py-1 [scrollbar-width:none]">
        {abas.map((a) => (
          <Link
            key={a.id}
            href={`/admin/alunos/${aluno.id}${a.id === "visao" ? "" : `?aba=${a.id}`}`}
            scroll={false}
            aria-current={aba === a.id ? "page" : undefined}
            className={cn(
              "inline-flex h-9 shrink-0 items-center rounded-full border px-4 text-sm font-medium transition-colors",
              aba === a.id ? "border-primary bg-primary text-primary-foreground" : "border-input text-muted-foreground hover:border-primary/60 hover:text-foreground",
            )}
          >
            {a.rotulo}
          </Link>
        ))}
      </nav>

      {aba === "visao" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Resumo cadastral</CardTitle>
            </CardHeader>
            <CardContent>
              <Grade>
                <Item rotulo="Data de nascimento">{formatarDataBr(aluno.data_nascimento)}</Item>
                <Item rotulo="Sexo">{rotulo(SEXOS, aluno.sexo)}</Item>
                <Item rotulo="Cadastro">{formatarDataHora(aluno.criado_em)}</Item>
                <Item rotulo="Origem do cadastro">{rotulo(CANAIS, aluno.canal_cadastro)}</Item>
                <Item rotulo="Como conheceu">
                  {aluno.origem_conhecimento === "outros" ? aluno.origem_outro : rotulo(ORIGENS, aluno.origem_conhecimento)}
                </Item>
                <Item rotulo="Situação desde">{formatarDataHora(aluno.situacao_alterada_em)}</Item>
              </Grade>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Contato</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="flex flex-col gap-4">
                <Item rotulo="WhatsApp">{formatarTelefone(aluno.whatsapp_contato)}{!aluno.whatsapp && aluno.whatsapp_contato ? " (responsável)" : ""}</Item>
                <Item rotulo="E-mail">{aluno.email}</Item>
                {principal && <Item rotulo="Responsável">{principal.nome}</Item>}
              </dl>
            </CardContent>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Informações esportivas</CardTitle>
            </CardHeader>
            <CardContent>
              <Grade>
                <Item rotulo="Faixa">
                  <FaixaRotulo faixa={faixaAtual} graus={grausAtuais} validada={Boolean(esp?.faixa_validada)} />
                </Item>
                <Item rotulo="Experiência">{esp?.ja_praticou ? rotulo(TEMPOS_EXPERIENCIA, esp.tempo_experiencia) : "Iniciante"}</Item>
                <Item rotulo="Objetivos">{aluno.objetivos.join(", ")}</Item>
              </Grade>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Situação</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              <SituacaoBadge situacao={aluno.situacao} />
              {aluno.menor && (
                <p className="flex items-center gap-2 text-muted-foreground">
                  {aluno.autorizacao_responsavel === "confirmada" ? (
                    <ShieldCheck className="size-4 text-sucesso" />
                  ) : (
                    <ShieldAlert className="size-4 text-alerta" />
                  )}
                  Autorização do responsável {aluno.autorizacao_responsavel === "confirmada" ? "confirmada" : "pendente"}
                </p>
              )}
            </CardContent>
          </Card>
          {(aluno.observacoes || tem(sessao, "alunos.observacoes")) && (
            <Card className="lg:col-span-3">
              <CardHeader>
                <CardTitle>Observações</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-5">
                {aluno.observacoes && (
                  <div className="rounded-lg bg-muted/50 p-3 text-sm">
                    <p className="mb-1 text-xs text-muted-foreground">Informada pelo aluno no cadastro</p>
                    <p className="whitespace-pre-line">{aluno.observacoes}</p>
                  </div>
                )}
                {tem(sessao, "alunos.observacoes") && (
                  <div className="flex flex-col gap-3">
                    <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Observações internas</p>
                    {!aluno.anonimizado_em && <NovaObservacao alunoId={aluno.id} />}
                    <ul className="flex flex-col gap-2">
                      {dados.observacoes.map((o) => (
                        <li key={o.id} className="rounded-lg border p-3 text-sm">
                          <p className="whitespace-pre-line">{o.texto}</p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {o.autor ?? "Equipe"} · {formatarDataHora(o.criado_em)}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {aba === "pessoais" && (
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Informações pessoais</CardTitle>
            </CardHeader>
            <CardContent>
              <Grade>
                <Item rotulo="Nome completo">{aluno.nome}</Item>
                <Item rotulo="Data de nascimento">{formatarDataBr(aluno.data_nascimento)} ({aluno.idade} anos)</Item>
                <Item rotulo="Sexo">{rotulo(SEXOS, aluno.sexo)}</Item>
                <Item rotulo="CPF">{aluno.cpf ? (tem(sessao, "alunos.editar") ? mascararCpf(aluno.cpf) : ocultarCpf(aluno.cpf)) : "—"}</Item>
              </Grade>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Endereço</CardTitle>
            </CardHeader>
            <CardContent>
              {end && (end.logradouro || end.cep || end.cidade) ? (
                <Grade>
                  <Item rotulo="CEP">{end.cep ? mascararCep(end.cep) : "—"}</Item>
                  <Item rotulo="Logradouro">{[end.logradouro, end.numero].filter(Boolean).join(", ")}</Item>
                  <Item rotulo="Complemento">{end.complemento}</Item>
                  <Item rotulo="Bairro">{end.bairro}</Item>
                  <Item rotulo="Cidade / UF">{[end.cidade, end.estado].filter(Boolean).join(" / ")}</Item>
                </Grade>
              ) : (
                <p className="text-sm text-muted-foreground">Endereço não informado.</p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Contatos</CardTitle>
            </CardHeader>
            <CardContent>
              <Grade>
                <Item rotulo="WhatsApp do aluno">{formatarTelefone(aluno.whatsapp)}</Item>
                <Item rotulo="E-mail">{aluno.email}</Item>
                {principal && <Item rotulo="WhatsApp do responsável">{formatarTelefone(principal.whatsapp)}</Item>}
              </Grade>
            </CardContent>
          </Card>
          {tem(sessao, "lgpd.gerenciar") && !aluno.anonimizado_em && ["arquivado", "rejeitado"].includes(aluno.situacao) && (
            <Card className="border-destructive/30">
              <CardHeader>
                <CardTitle>Exclusão de dados (LGPD)</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col items-start gap-3 text-sm text-muted-foreground">
                <p>Use somente para atender solicitação do titular ou ao fim do prazo de retenção. A ação é irreversível.</p>
                <BotaoAnonimizar alunoId={aluno.id} nome={aluno.nome} />
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {aba === "esportivo" && (
        <Card>
          <CardHeader>
            <CardTitle>Perfil esportivo</CardTitle>
          </CardHeader>
          <CardContent>
            {esp ? (
              <Grade>
                <Item rotulo="Já praticou Jiu-Jitsu">{esp.ja_praticou ? "Sim" : "Não"}</Item>
                <Item rotulo="Experiência">{esp.ja_praticou ? rotulo(TEMPOS_EXPERIENCIA, esp.tempo_experiencia) : "—"}</Item>
                <Item rotulo="Academia anterior">{esp.academia_anterior}</Item>
                <Item rotulo="Faixa declarada">
                  <FaixaRotulo faixa={esp.faixa_declarada} graus={esp.graus_declarados} />
                </Item>
                <Item rotulo="Faixa validada">
                  {esp.faixa_validada ? (
                    <span className="flex flex-col gap-1">
                      <FaixaRotulo faixa={esp.faixa_validada} graus={esp.graus_validados ?? 0} />
                      <span className="text-xs font-normal text-muted-foreground">em {formatarDataHora(esp.graduacao_validada_em)}</span>
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Aguardando validação</span>
                  )}
                </Item>
                <Item rotulo="Peso">{esp.peso_kg ? `${esp.peso_kg.toLocaleString("pt-BR")} kg` : "—"}</Item>
                <Item rotulo="Altura">{esp.altura_cm ? `${esp.altura_cm} cm` : "—"}</Item>
                <Item rotulo="Objetivos">
                  {[...aluno.objetivos.filter((o) => o !== "Outros"), esp.objetivo_outro].filter(Boolean).join(", ")}
                </Item>
              </Grade>
            ) : (
              <p className="text-sm text-muted-foreground">Sem perfil esportivo.</p>
            )}
          </CardContent>
        </Card>
      )}

      {aba === "saude" && podeSaude && (
        <div className="flex flex-col gap-4">
          <Alert variant="info">
            <HeartPulse />
            <AlertDescription className="mt-0 text-foreground">
              Informação sensível. Este acesso foi registrado na auditoria.
            </AlertDescription>
          </Alert>
          <Card>
            <CardHeader>
              <CardTitle>Informações de segurança</CardTitle>
            </CardHeader>
            <CardContent>
              {dados.saude ? (
                <Grade className="lg:grid-cols-2">
                  <Item rotulo="Lesão ou restrição">{dados.saude.possui_lesao ? dados.saude.lesao_descricao || "Sim" : "Não"}</Item>
                  <Item rotulo="Condição que exige cuidados">{dados.saude.possui_condicao ? dados.saude.condicao_descricao || "Sim" : "Não"}</Item>
                  <Item rotulo="Cuidados complementares">{dados.saude.cuidados_complementares}</Item>
                  <Item rotulo="Atualizado em">{formatarDataHora(dados.saude.atualizado_em)}</Item>
                </Grade>
              ) : (
                <p className="text-sm text-muted-foreground">Nenhuma informação de saúde registrada.</p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Contatos de emergência</CardTitle>
            </CardHeader>
            <CardContent>
              {dados.contatos.length ? (
                <ul className="flex flex-col divide-y">
                  {dados.contatos.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-3 py-3 first:pt-0">
                      <div>
                        <p className="font-medium">{c.nome}</p>
                        <p className="text-xs text-muted-foreground">{c.relacionamento ?? "—"}</p>
                      </div>
                      <a href={`tel:+${c.telefone}`} className="inline-flex items-center gap-2 text-sm font-medium hover:underline">
                        <Phone className="size-4" /> {formatarTelefone(c.telefone)}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">Nenhum contato de emergência informado.</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {aba === "responsaveis" && (
        <div className="flex flex-col gap-4">
          {aluno.menor && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  Autorização de participação
                  {aluno.autorizacao_responsavel === "confirmada" ? (
                    <Badge variant="sucesso">Confirmada</Badge>
                  ) : (
                    <Badge variant="alerta">Pendente</Badge>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                {autorizacao && (
                  <p className="text-xs text-muted-foreground">
                    Último link: gerado em {formatarDataHora(autorizacao.criado_em)} ·{" "}
                    {autorizacao.status === "confirmada"
                      ? `confirmado em ${formatarDataHora(autorizacao.confirmada_em)}`
                      : autorizacao.status === "pendente"
                        ? new Date(autorizacao.expira_em) < new Date()
                          ? "expirado"
                          : `válido até ${formatarDataHora(autorizacao.expira_em)}`
                        : "substituído"}
                  </p>
                )}
                {aluno.autorizacao_responsavel !== "confirmada" && !aluno.anonimizado_em && (
                  <AutorizacaoResponsavel
                    alunoId={aluno.id}
                    temResponsavel={Boolean(principal)}
                    podeEditar={tem(sessao, "alunos.editar")}
                    podeAprovar={tem(sessao, "alunos.aprovar")}
                    documentos={dados.documentosVigentes.filter((d) => d.aplica_a === "todos" || aluno.menor)}
                    responsavelNome={principal?.nome ?? ""}
                  />
                )}
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Responsáveis legais</CardTitle>
              {podeEditar && <GerenciarResponsavel alunoId={aluno.id} />}
            </CardHeader>
            <CardContent>
              {responsaveis.length ? (
                <ul className="flex flex-col divide-y">
                  {responsaveis.map((r) => (
                    <li key={r.id} className="flex flex-col gap-3 py-4 first:pt-0 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex flex-col gap-1">
                        <p className="flex items-center gap-2 font-medium">
                          {r.nome} {r.principal && <Badge variant="outline">Principal</Badge>}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {[r.parentesco, formatarTelefone(r.whatsapp), r.email, r.cpf ? ocultarCpf(r.cpf) : null].filter((x) => x && x !== "—").join(" · ")}
                        </p>
                      </div>
                      {podeEditar && (
                        <div className="flex gap-1">
                          {r.whatsapp && (
                            <a
                              href={linkWhatsApp(r.whatsapp, `Olá, ${r.nome.split(" ")[0]}! Aqui é a equipe do CJJ — Jiu-Jitsu de Cristo.`)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium hover:bg-accent"
                            >
                              WhatsApp
                            </a>
                          )}
                          <GerenciarResponsavel
                            alunoId={aluno.id}
                            responsavel={{
                              id: r.id,
                              nome: r.nome,
                              cpf: r.cpf ? mascararCpf(r.cpf) : "",
                              whatsapp: r.whatsapp ? formatarTelefone(r.whatsapp) : "",
                              email: r.email ?? "",
                              parentesco: r.parentesco ?? "",
                            }}
                          />
                          <BotaoDesvincular alunoId={aluno.id} responsavelId={r.id} nome={r.nome} />
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <EstadoVazio icone={ShieldCheck} titulo="Nenhum responsável vinculado" className="py-8" />
              )}
            </CardContent>
          </Card>
          {podeDocs && dados.aceites.filter((x) => x.aceito_por_tipo === "responsavel").length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Autorizações do responsável</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="flex flex-col gap-2 text-sm">
                  {dados.aceites
                    .filter((x) => x.aceito_por_tipo === "responsavel")
                    .map((x) => (
                      <li key={x.id} className="flex flex-wrap items-center justify-between gap-2">
                        <span>
                          {x.documento} <span className="text-muted-foreground">v{x.versao}</span>
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {x.decisao === "aceito" ? "Aceito" : "Recusado"} por {x.aceito_por_nome} · {FORMAS[x.forma_confirmacao]} ·{" "}
                          {formatarDataHora(x.aceito_em)}
                          {x.revogado_em && " · revogado"}
                        </span>
                      </li>
                    ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {aba === "documentos" && podeDocs && (
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Termos e autorizações</CardTitle>
            </CardHeader>
            <CardContent className="relative overflow-x-auto">
              {dados.aceites.length ? (
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr className="border-b">
                      <th className="py-2 pr-3 font-medium">Documento</th>
                      <th className="py-2 pr-3 font-medium">Decisão</th>
                      <th className="py-2 pr-3 font-medium">Por</th>
                      <th className="py-2 pr-3 font-medium">Forma</th>
                      <th className="py-2 pr-3 font-medium">Data e hora</th>
                      <th className="py-2 font-medium">
                        <span className="sr-only">Ações</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {dados.aceites.map((x) => (
                      <tr key={x.id} className={cn(x.revogado_em && "text-muted-foreground")}>
                        <td className="py-3 pr-3">
                          {x.documento} <span className="text-xs text-muted-foreground">v{x.versao}</span>
                          {x.provisorio && <Badge variant="alerta" className="ml-2">provisório</Badge>}
                        </td>
                        <td className="py-3 pr-3">
                          {x.revogado_em ? (
                            <Badge variant="neutro">Revogado</Badge>
                          ) : x.decisao === "aceito" ? (
                            <Badge variant="sucesso">Aceito</Badge>
                          ) : (
                            <Badge variant="perigo">Recusado</Badge>
                          )}
                        </td>
                        <td className="py-3 pr-3">
                          {x.aceito_por_nome}
                          <span className="block text-xs text-muted-foreground">
                            {x.aceito_por_tipo === "responsavel" ? "Responsável" : x.aceito_por_tipo === "aluno" ? "Aluno" : "Equipe"}
                            {x.registrado_por && ` · registrado por ${x.registrado_por}`}
                          </span>
                        </td>
                        <td className="py-3 pr-3">{FORMAS[x.forma_confirmacao]}</td>
                        <td className="py-3 pr-3 whitespace-nowrap">
                          {formatarDataHora(x.aceito_em)}
                          {x.revogado_em && <span className="block text-xs">revogado em {formatarDataHora(x.revogado_em)}</span>}
                        </td>
                        <td className="py-3 text-right">
                          {!x.revogado_em && x.decisao === "aceito" && podeEditar && (
                            <BotaoRevogarAceite alunoId={aluno.id} aceiteId={x.id} documento={x.documento} />
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <EstadoVazio icone={FileText} titulo="Nenhum aceite registrado" className="py-8" />
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Arquivos anexados</CardTitle>
              {tem(sessao, "alunos.documentos.enviar") && !aluno.anonimizado_em && <EnviarArquivo alunoId={aluno.id} />}
            </CardHeader>
            <CardContent>
              {dados.arquivos.length ? (
                <ul className="flex flex-col divide-y">
                  {dados.arquivos.map((f) => (
                    <li key={f.id} className="flex items-center justify-between gap-3 py-3 first:pt-0">
                      <div className="flex min-w-0 items-center gap-3">
                        <FileText className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{f.titulo}</p>
                          <p className="text-xs text-muted-foreground">
                            {(f.tamanho_bytes / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} KB · {formatarDataHora(f.criado_em)}
                            {f.criado_por && ` · ${f.criado_por}`}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <AbrirArquivo documentoId={f.id} />
                        {tem(sessao, "alunos.documentos.enviar") && <RemoverArquivo alunoId={aluno.id} documentoId={f.id} />}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <EstadoVazio icone={FileText} titulo="Nenhum arquivo anexado" className="py-8" />
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {aba === "historico" && (
        <Card>
          <CardHeader>
            <CardTitle>Histórico</CardTitle>
          </CardHeader>
          <CardContent>
            {dados.historico.length ? (
              <ol className="relative flex flex-col gap-5 border-l pl-6">
                {dados.historico.map((h) => (
                  <li key={h.id} className="relative">
                    <span className="absolute top-1.5 -left-[29px] size-2.5 rounded-full border-2 border-background bg-foreground" aria-hidden />
                    <p className="text-sm">{h.descricao}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {formatarDataHora(h.criado_em)} · {h.usuario ?? "Sistema"}
                    </p>
                  </li>
                ))}
              </ol>
            ) : (
              <EstadoVazio icone={History} titulo="Sem registros" className="py-8" />
            )}
            {dados.observacoes.length > 0 && (
              <div className="mt-8 border-t pt-6">
                <p className="mb-3 flex items-center gap-2 text-sm font-semibold">
                  <StickyNote className="size-4" /> Observações internas
                </p>
                <ul className="flex flex-col gap-2">
                  {dados.observacoes.map((o) => (
                    <li key={o.id} className="text-sm">
                      {o.texto}{" "}
                      <span className="text-xs text-muted-foreground">
                        — {o.autor ?? "Equipe"}, {formatarDataHora(o.criado_em)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </>
  );
}

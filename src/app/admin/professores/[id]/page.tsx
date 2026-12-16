import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarClock, CalendarDays, FileText, History, KeyRound, Link2 } from "lucide-react";
import { exigirPainel, tem } from "@/lib/auth/sessao";
import { cn } from "@/lib/utils";
import { criarClienteServidor } from "@/lib/supabase/server";
import { CabecalhoPagina, EstadoVazio } from "@/components/painel/cabecalho-pagina";
import { AbasLink } from "@/components/painel/abas-link";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FaixaBarra, type FaixaVisual } from "@/components/marca/faixa";
import { calcularIdade, formatarDataBr, formatarDataHora } from "@/lib/validacao/idade";
import { formatarTelefone, linkWhatsApp } from "@/lib/validacao/telefone";
import { ocultarCpf } from "@/lib/validacao/cpf";
import { mascararCep } from "@/lib/validacao/cep";
import { SEXOS, rotulo } from "@/modules/alunos/constantes";
import { DIAS_SEMANA, PUBLICOS, TIPOS_DOCUMENTO_PROFESSOR, TIPOS_VINCULO, formatarHora, type AcessoStatus, type SituacaoProfessor } from "@/modules/professores/constantes";
import { AcessoBadge, SituacaoProfessorBadge } from "@/modules/professores/componentes/selos";
import {
  AbrirDocumentoProfessor,
  AcoesAcesso,
  AcoesPerfilProfessor,
  EnviarDocumentoProfessor,
  FotoProfessor,
  PermissoesTecnicas,
  RemoverDocumentoProfessor,
  type PermissaoTecnica,
} from "@/modules/professores/componentes/perfil/ilhas";

export const metadata: Metadata = { title: "Perfil do professor" };

function Item({ rotulo: r, children, className }: { rotulo: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <dt className="text-xs text-muted-foreground">{r}</dt>
      <dd className="text-sm font-medium break-words whitespace-pre-line">{children || "—"}</dd>
    </div>
  );
}

function Grade({ children, className }: { children: React.ReactNode; className?: string }) {
  return <dl className={cn("grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3", className)}>{children}</dl>;
}

type Disponibilidade = { dia_semana: number; hora_inicio: string; hora_fim: string };

type Resumo = {
  acesso_status: AcessoStatus;
  convite_enviado_em: string | null;
  acesso_ativado_em: string | null;
  conta_vinculada: boolean;
  email_conta: string | null;
  ultimo_acesso: string | null;
  funcoes: { codigo: string; nome: string; ativo: boolean }[] | null;
  permissoes_tecnicas: PermissaoTecnica[] | null;
};

const um = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

export default async function PerfilProfessorPagina({ params, searchParams }: PageProps<"/admin/professores/[id]">) {
  const sessao = await exigirPainel();
  if (!tem(sessao, "professores.ver")) notFound();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const sp = await searchParams;
  const podeDocs = tem(sessao, "professores.documentos");
  const podeAcessos = tem(sessao, "professores.acessos");
  const podeConvidar = tem(sessao, "professores.convidar");

  const abas = [
    { id: "visao", rotulo: "Visão geral" },
    { id: "pessoais", rotulo: "Dados pessoais" },
    { id: "tecnico", rotulo: "Perfil técnico" },
    { id: "vinculo", rotulo: "Vínculo profissional" },
    { id: "disponibilidade", rotulo: "Disponibilidade" },
    ...(podeDocs ? [{ id: "documentos", rotulo: "Documentos" }] : []),
    { id: "acessos", rotulo: "Acessos e permissões" },
    { id: "historico", rotulo: "Histórico" },
  ];
  const abaPedida = typeof sp.aba === "string" ? sp.aba : "visao";
  const aba = abas.some((a) => a.id === abaPedida) ? abaPedida : "visao";

  const supabase = await criarClienteServidor();
  const { data: p } = await supabase
    .from("professores")
    .select(
      "*, funcoes_tecnicas(nome), professores_perfil_tecnico(*, faixas(nome, cor_principal, cor_secundaria, padrao, cor_ponteira)), professores_modalidades(modalidades(nome, ordem)), professores_disponibilidades(dia_semana, hora_inicio, hora_fim)",
    )
    .eq("id", id)
    .eq("academia_id", sessao.academia.id)
    .maybeSingle();
  if (!p) notFound();

  const tecnico = um(p.professores_perfil_tecnico) as (Record<string, unknown> & { faixas: FaixaVisual | FaixaVisual[] | null }) | null;
  const faixa = um(tecnico?.faixas ?? null);
  const graus = Number(tecnico?.graus ?? 0);
  const modalidades = ((p.professores_modalidades ?? []) as unknown as { modalidades: { nome: string; ordem: number } | null }[])
    .map((m) => m.modalidades)
    .filter((m): m is { nome: string; ordem: number } => Boolean(m))
    .sort((a, b) => a.ordem - b.ordem)
    .map((m) => m.nome);
  const disponibilidade = ((p.professores_disponibilidades ?? []) as Disponibilidade[]).sort(
    (a, b) => a.dia_semana - b.dia_semana || a.hora_inicio.localeCompare(b.hora_inicio),
  );
  const funcao = um(p.funcoes_tecnicas as { nome: string } | { nome: string }[] | null)?.nome ?? "—";
  const situacao = p.situacao as SituacaoProfessor;
  const acesso = p.acesso_status as AcessoStatus;

  const [foto, aluno, resumo, documentos, historico] = await Promise.all([
    p.foto_path ? supabase.storage.from("professores-documentos").createSignedUrl(p.foto_path, 3600) : Promise.resolve(null),
    p.aluno_id && tem(sessao, "alunos.ver")
      ? supabase.from("alunos").select("id, nome, matricula, situacao").eq("id", p.aluno_id).maybeSingle()
      : Promise.resolve(null),
    aba === "acessos" || aba === "visao" ? supabase.rpc("professor_acesso_resumo", { p_professor_id: id }) : Promise.resolve(null),
    aba === "documentos" && podeDocs
      ? supabase
          .from("professores_documentos")
          .select("id, tipo, titulo, mime_type, tamanho_bytes, criado_em, criado_por")
          .eq("professor_id", id)
          .is("removido_em", null)
          .order("criado_em", { ascending: false })
      : Promise.resolve(null),
    aba === "historico"
      ? supabase
          .from("professores_historico")
          .select("id, tipo, descricao, usuario_id, criado_em")
          .eq("professor_id", id)
          .order("criado_em", { ascending: false })
          .limit(200)
      : Promise.resolve(null),
  ]);
  const fotoUrl = foto && "data" in foto ? (foto.data?.signedUrl ?? null) : null;
  const alunoVinculado = aluno?.data as { id: string; nome: string; matricula: string | null; situacao: string } | null | undefined;
  const r = (resumo?.data ?? null) as Resumo | null;

  // Nomes de quem registrou (histórico e documentos).
  const ids = new Set<string>();
  for (const h of (historico?.data ?? []) as { usuario_id: string | null }[]) if (h.usuario_id) ids.add(h.usuario_id);
  for (const d of (documentos?.data ?? []) as { criado_por: string | null }[]) if (d.criado_por) ids.add(d.criado_por);
  const nomes = new Map<string, string>();
  if (ids.size) {
    const { data } = await supabase.rpc("nomes_usuarios", { p_academia_id: sessao.academia.id, p_ids: [...ids] });
    for (const n of (data ?? []) as { id: string; nome: string }[]) nomes.set(n.id, n.nome);
  }
  const nome = (uid: string | null) => (uid ? (nomes.get(uid) ?? "Equipe") : "Sistema");

  const idade = calcularIdade(p.data_nascimento);
  const primeiroNome = p.nome.split(" ")[0];
  const whatsapp = linkWhatsApp(p.whatsapp, `Olá, ${primeiroNome}! Aqui é a equipe do CJJ — Jiu-Jitsu de Cristo.`);
  const resumoAcoes = { id: p.id, nome: p.nome, situacao, whatsapp: p.whatsapp, email: p.email, acesso_status: acesso };
  const base = `/admin/professores/${p.id}`;

  const porDia = DIAS_SEMANA.map((d) => ({ ...d, itens: disponibilidade.filter((x) => x.dia_semana === d.valor) }));

  return (
    <>
      <CabecalhoPagina
        trilha={[{ rotulo: "Painel", href: "/admin" }, { rotulo: "Professores", href: "/admin/professores" }, { rotulo: p.nome }]}
        className="mb-4 sm:mb-4"
      />

      <section className="mb-6 flex flex-col gap-5 rounded-2xl border bg-card p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-4 sm:items-center sm:gap-5">
          <FotoProfessor professorId={p.id} nome={p.nome} url={fotoUrl} podeEditar={tem(sessao, "professores.editar") && situacao !== "arquivado"} />
          <div className="flex min-w-0 flex-col gap-2">
            <h1 className="text-2xl leading-tight font-semibold sm:text-3xl">
              {p.nome}
              {p.apelido && <span className="ml-2 text-lg font-normal text-muted-foreground">“{p.apelido}”</span>}
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
              <span className="font-mono text-xs">{p.codigo}</span>
              <span>{funcao}</span>
              {p.data_entrada && (
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="size-3.5" aria-hidden /> Entrada em {formatarDataBr(p.data_entrada)}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <SituacaoProfessorBadge situacao={situacao} />
              <AcessoBadge acesso={acesso} />
              {faixa && (
                <span className="inline-flex items-center gap-2 text-sm">
                  <FaixaBarra faixa={faixa} graus={graus} />
                  {faixa.nome} · {graus} grau{graus === 1 ? "" : "s"}
                </span>
              )}
            </div>
          </div>
        </div>
        <AcoesPerfilProfessor professor={resumoAcoes} permissoes={sessao.permissoes} whatsapp={whatsapp} />
      </section>

      {situacao !== "ativo" && (
        <Alert variant="alerta" className="mb-6">
          <div>
            <AlertTitle>{situacao === "arquivado" ? "Professor arquivado" : "Professor inativo"}</AlertTitle>
            <AlertDescription>
              {p.situacao_motivo ? `Motivo: ${p.situacao_motivo}. ` : ""}
              As permissões técnicas ficam suspensas enquanto o professor não estiver ativo.
            </AlertDescription>
          </div>
        </Alert>
      )}

      <AbasLink abas={abas} atual={aba} base={base} />

      {aba === "visao" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Resumo</CardTitle>
            </CardHeader>
            <CardContent>
              <Grade>
                <Item rotulo="Função técnica">{funcao}</Item>
                <Item rotulo="Tipo de vínculo">{rotulo(TIPOS_VINCULO, p.tipo_vinculo)}</Item>
                <Item rotulo="Público atendido">{rotulo(PUBLICOS, p.publico)}</Item>
                <Item rotulo="Modalidades">{modalidades.join(", ")}</Item>
                <Item rotulo="WhatsApp">{formatarTelefone(p.whatsapp)}</Item>
                <Item rotulo="Idade">{idade !== null ? `${idade} anos` : "—"}</Item>
              </Grade>
            </CardContent>
          </Card>
          <div className="flex flex-col gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Disponibilidade</CardTitle>
              </CardHeader>
              <CardContent>
                {disponibilidade.length ? (
                  <ul className="flex flex-col gap-1.5 text-sm">
                    {porDia
                      .filter((d) => d.itens.length)
                      .map((d) => (
                        <li key={d.valor} className="flex justify-between gap-3">
                          <span className="text-muted-foreground">{d.curto}</span>
                          <span className="numeros-tabulares text-right">
                            {d.itens.map((x) => `${formatarHora(x.hora_inicio)}–${formatarHora(x.hora_fim)}`).join(", ")}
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
                <CardTitle>Acesso ao sistema</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 text-sm">
                <AcessoBadge acesso={acesso} />
                {r?.convite_enviado_em && acesso === "convite_enviado" && (
                  <p className="text-muted-foreground">Convite enviado em {formatarDataHora(r.convite_enviado_em)}.</p>
                )}
                {alunoVinculado && (
                  <p className="flex items-center gap-2">
                    <Link2 className="size-4 text-primary" aria-hidden />
                    <span>
                      Também é aluno:{" "}
                      <Link href={`/admin/alunos/${alunoVinculado.id}`} className="font-medium underline">
                        {alunoVinculado.matricula ?? alunoVinculado.nome}
                      </Link>
                    </span>
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {aba === "pessoais" && (
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Dados pessoais</CardTitle>
            </CardHeader>
            <CardContent>
              <Grade>
                <Item rotulo="Nome completo">{p.nome}</Item>
                <Item rotulo="Apelido">{p.apelido}</Item>
                <Item rotulo="Data de nascimento">
                  {formatarDataBr(p.data_nascimento)}
                  {idade !== null ? ` · ${idade} anos` : ""}
                </Item>
                <Item rotulo="Sexo">{rotulo(SEXOS, p.sexo)}</Item>
                <Item rotulo="CPF">{p.cpf ? ocultarCpf(p.cpf) : null}</Item>
                <Item rotulo="WhatsApp">{formatarTelefone(p.whatsapp)}</Item>
                <Item rotulo="E-mail">{p.email}</Item>
              </Grade>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Endereço</CardTitle>
            </CardHeader>
            <CardContent>
              <Grade>
                <Item rotulo="CEP">{p.cep ? mascararCep(p.cep) : null}</Item>
                <Item rotulo="Logradouro" className="sm:col-span-2">
                  {[p.logradouro, p.numero, p.complemento].filter(Boolean).join(", ")}
                </Item>
                <Item rotulo="Bairro">{p.bairro}</Item>
                <Item rotulo="Cidade">{[p.cidade, p.estado].filter(Boolean).join(" / ")}</Item>
              </Grade>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Contato de emergência</CardTitle>
            </CardHeader>
            <CardContent>
              <Grade>
                <Item rotulo="Nome">{p.emergencia_nome}</Item>
                <Item rotulo="Telefone">{p.emergencia_telefone ? formatarTelefone(p.emergencia_telefone) : null}</Item>
                <Item rotulo="Relação">{p.emergencia_relacao}</Item>
              </Grade>
            </CardContent>
          </Card>
        </div>
      )}

      {aba === "tecnico" && (
        <Card>
          <CardHeader>
            <CardTitle>Perfil técnico</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center gap-3">
              {faixa ? (
                <>
                  <FaixaBarra faixa={faixa} graus={graus} altura={18} className="w-28" />
                  <span className="text-sm font-medium">
                    {faixa.nome} · {graus} grau{graus === 1 ? "" : "s"}
                  </span>
                </>
              ) : (
                <span className="text-sm text-muted-foreground">Faixa não informada.</span>
              )}
            </div>
            <Grade>
              <Item rotulo="Última graduação">{tecnico?.data_ultima_graduacao ? formatarDataBr(String(tecnico.data_ultima_graduacao)) : null}</Item>
              <Item rotulo="Início no Jiu-Jitsu">{tecnico?.ano_inicio_jiu_jitsu ? String(tecnico.ano_inicio_jiu_jitsu) : null}</Item>
              <Item rotulo="Início como professor">{tecnico?.ano_inicio_professor ? String(tecnico.ano_inicio_professor) : null}</Item>
              <Item rotulo="Mestre responsável">{tecnico?.mestre_graduacao as string}</Item>
              <Item rotulo="Equipe de origem">{tecnico?.equipe_origem as string}</Item>
              <Item rotulo="Federação">
                {[tecnico?.federacao, tecnico?.registro_federacao ? `registro ${tecnico.registro_federacao}` : null].filter(Boolean).join(" · ")}
              </Item>
              <Item rotulo="Certificações" className="sm:col-span-2 lg:col-span-3">
                {tecnico?.certificacoes as string}
              </Item>
              <Item rotulo="Especialidades" className="sm:col-span-2 lg:col-span-3">
                {tecnico?.especialidades as string}
              </Item>
              <Item rotulo="Histórico esportivo" className="sm:col-span-2 lg:col-span-3">
                {tecnico?.historico_esportivo as string}
              </Item>
            </Grade>
          </CardContent>
        </Card>
      )}

      {aba === "vinculo" && (
        <Card>
          <CardHeader>
            <CardTitle>Vínculo profissional</CardTitle>
          </CardHeader>
          <CardContent>
            <Grade>
              <Item rotulo="Código">{p.codigo}</Item>
              <Item rotulo="Função técnica">{funcao}</Item>
              <Item rotulo="Tipo de vínculo">{rotulo(TIPOS_VINCULO, p.tipo_vinculo)}</Item>
              <Item rotulo="Data de entrada">{p.data_entrada ? formatarDataBr(p.data_entrada) : null}</Item>
              <Item rotulo="Público atendido">{rotulo(PUBLICOS, p.publico)}</Item>
              <Item rotulo="Modalidades">{modalidades.join(", ")}</Item>
              <Item rotulo="Situação">
                <SituacaoProfessorBadge situacao={situacao} />
              </Item>
              <Item rotulo="Situação desde">{formatarDataHora(p.situacao_alterada_em)}</Item>
              <Item rotulo="Cadastrado em">{formatarDataHora(p.criado_em)}</Item>
              <Item rotulo="Observações internas" className="sm:col-span-2 lg:col-span-3">
                {p.observacoes_internas}
              </Item>
            </Grade>
          </CardContent>
        </Card>
      )}

      {aba === "disponibilidade" && (
        <Card>
          <CardHeader>
            <CardTitle>Disponibilidade semanal</CardTitle>
          </CardHeader>
          <CardContent>
            {disponibilidade.length ? (
              <ul className="flex flex-col divide-y">
                {porDia.map((d) => (
                  <li key={d.valor} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-sm font-medium">{d.rotulo}</span>
                    {d.itens.length ? (
                      <span className="flex flex-wrap gap-2">
                        {d.itens.map((x) => (
                          <Badge key={x.hora_inicio} variant="outline" className="numeros-tabulares">
                            {formatarHora(x.hora_inicio)} – {formatarHora(x.hora_fim)}
                          </Badge>
                        ))}
                      </span>
                    ) : (
                      <span className="text-sm text-muted-foreground">Indisponível</span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <EstadoVazio icone={CalendarClock} titulo="Nenhum horário informado" descricao="Edite o cadastro para registrar a disponibilidade." className="py-8" />
            )}
          </CardContent>
        </Card>
      )}

      {aba === "documentos" && podeDocs && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <CardTitle>Documentos</CardTitle>
            {situacao !== "arquivado" && <EnviarDocumentoProfessor professorId={p.id} />}
          </CardHeader>
          <CardContent>
            {documentos?.data?.length ? (
              <ul className="flex flex-col divide-y">
                {(documentos.data as { id: string; tipo: string; titulo: string; tamanho_bytes: number; criado_em: string; criado_por: string | null }[]).map((d) => (
                  <li key={d.id} className="flex items-center gap-3 py-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-primary/40 text-primary" aria-hidden>
                      <FileText className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{d.titulo}</p>
                      <p className="text-xs text-muted-foreground">
                        {rotulo(TIPOS_DOCUMENTO_PROFESSOR, d.tipo)} · {(d.tamanho_bytes / 1024).toFixed(0)} KB · {formatarDataHora(d.criado_em)} · {nome(d.criado_por)}
                      </p>
                    </div>
                    <AbrirDocumentoProfessor documentoId={d.id} />
                    {situacao !== "arquivado" && <RemoverDocumentoProfessor professorId={p.id} documentoId={d.id} titulo={d.titulo} />}
                  </li>
                ))}
              </ul>
            ) : (
              <EstadoVazio icone={FileText} titulo="Nenhum documento" descricao="Anexe certificados e comprovantes de graduação." className="py-8" />
            )}
          </CardContent>
        </Card>
      )}

      {aba === "acessos" && (
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Acesso ao sistema</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <Grade>
                <Item rotulo="Situação do acesso">
                  <AcessoBadge acesso={acesso} />
                </Item>
                <Item rotulo="E-mail do cadastro">{p.email}</Item>
                {r?.email_conta !== undefined && r?.conta_vinculada && <Item rotulo="Conta vinculada">{r.email_conta}</Item>}
                {r?.convite_enviado_em && <Item rotulo="Convite enviado em">{formatarDataHora(r.convite_enviado_em)}</Item>}
                {r?.acesso_ativado_em && <Item rotulo="Primeiro acesso">{formatarDataHora(r.acesso_ativado_em)}</Item>}
                {r?.ultimo_acesso && <Item rotulo="Último acesso">{formatarDataHora(r.ultimo_acesso)}</Item>}
              </Grade>
              {r?.funcoes && r.funcoes.length > 0 && (
                <div className="flex flex-col gap-2">
                  <p className="text-xs text-muted-foreground">Perfis de acesso da conta nesta academia</p>
                  <div className="flex flex-wrap gap-2">
                    {r.funcoes.map((f) => (
                      <Badge key={f.codigo} variant={f.ativo ? "outline" : "neutro"}>
                        {f.nome}
                        {!f.ativo && " (suspenso)"}
                      </Badge>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    A função técnica não concede acesso administrativo. Perfis administrativos são gerenciados em Configurações.
                  </p>
                </div>
              )}
              {!p.email && acesso === "sem_acesso" && (
                <p className="text-sm text-muted-foreground">Cadastre o e-mail do professor para poder convidá-lo.</p>
              )}
              {(podeConvidar || podeAcessos) && (
                <AcoesAcesso
                  professor={{ ...resumoAcoes, temConta: Boolean(r?.conta_vinculada) }}
                  podeConvidar={podeConvidar}
                  podeGerenciar={podeAcessos}
                />
              )}
            </CardContent>
          </Card>
          {r?.conta_vinculada && r.permissoes_tecnicas && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <KeyRound className="size-4" aria-hidden /> Permissões técnicas
                </CardTitle>
              </CardHeader>
              <CardContent>
                <PermissoesTecnicas
                  professorId={p.id}
                  permissoes={r.permissoes_tecnicas}
                  podeEditar={podeAcessos && p.usuario_id !== sessao.usuario.id}
                />
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {aba === "historico" && (
        <Card>
          <CardHeader>
            <CardTitle>Histórico</CardTitle>
          </CardHeader>
          <CardContent>
            {historico?.data?.length ? (
              <ol className="relative flex flex-col gap-5 border-l pl-6">
                {(historico.data as { id: string; descricao: string; usuario_id: string | null; criado_em: string }[]).map((h) => (
                  <li key={h.id} className="relative">
                    <span className="absolute top-1.5 -left-[29px] size-2.5 rounded-full border-2 border-background bg-foreground" aria-hidden />
                    <p className="text-sm">{h.descricao}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {formatarDataHora(h.criado_em)} · {nome(h.usuario_id)}
                    </p>
                  </li>
                ))}
              </ol>
            ) : (
              <EstadoVazio icone={History} titulo="Sem registros" className="py-8" />
            )}
          </CardContent>
        </Card>
      )}
    </>
  );
}

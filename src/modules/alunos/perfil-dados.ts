import "server-only";
import { criarClienteServidor } from "@/lib/supabase/server";
import { umDe } from "@/lib/supabase/tipos";
import type { Sessao } from "@/lib/auth/sessao";
import { tem } from "@/lib/auth/sessao";
import type { FaixaVisual } from "@/components/marca/faixa";
import type { Situacao } from "./constantes";

type Faixa = FaixaVisual & { id: string; max_graus: number };

export type PerfilAluno = {
  id: string;
  nome: string;
  matricula: string | null;
  data_nascimento: string;
  idade: number;
  menor: boolean;
  sexo: string | null;
  cpf: string | null;
  whatsapp: string | null;
  whatsapp_contato: string | null;
  email: string | null;
  situacao: Situacao;
  situacao_motivo: string | null;
  situacao_alterada_em: string;
  canal_cadastro: string;
  origem_conhecimento: string | null;
  origem_outro: string | null;
  observacoes: string | null;
  correcao_solicitada: boolean;
  correcao_motivo: string | null;
  duplicidade_status: "nenhuma" | "suspeita" | "descartada";
  duplicado_de: string | null;
  autorizacao_responsavel: "nao_aplicavel" | "pendente" | "confirmada";
  data_entrada: string | null;
  criado_em: string;
  anonimizado_em: string | null;
  fotoUrl: string | null;
  endereco: Record<string, string | null> | null;
  esportivo: {
    ja_praticou: boolean;
    tempo_experiencia: string | null;
    academia_anterior: string | null;
    faixa_declarada: Faixa | null;
    graus_declarados: number;
    faixa_validada: Faixa | null;
    graus_validados: number | null;
    graduacao_validada_em: string | null;
    peso_kg: number | null;
    altura_cm: number | null;
    objetivo_outro: string | null;
  } | null;
  objetivos: string[];
};

export type Responsavel = {
  id: string;
  nome: string;
  cpf: string | null;
  whatsapp: string | null;
  email: string | null;
  parentesco: string | null;
  principal: boolean;
};

export type Aceite = {
  id: string;
  documento: string;
  codigo: string;
  versao: number;
  provisorio: boolean;
  decisao: "aceito" | "recusado";
  aceito_por_tipo: string;
  aceito_por_nome: string;
  forma_confirmacao: string;
  aceito_em: string;
  revogado_em: string | null;
  motivo_revogacao: string | null;
  registrado_por: string | null;
};

export type ArquivoAluno = { id: string; titulo: string; mime_type: string; tamanho_bytes: number; criado_em: string; criado_por: string | null };
export type EventoHistorico = { id: string; tipo: string; descricao: string; criado_em: string; usuario: string | null };
export type Observacao = { id: string; texto: string; criado_em: string; autor: string | null };
export type Saude = {
  possui_lesao: boolean;
  lesao_descricao: string | null;
  possui_condicao: boolean;
  condicao_descricao: string | null;
  cuidados_complementares: string | null;
  atualizado_em: string;
} | null;
export type ContatoEmergencia = { id: string; nome: string; telefone: string; relacionamento: string | null };

const FAIXA = "id, nome, cor_principal, cor_secundaria, padrao, cor_ponteira, max_graus";

export async function carregarPerfil(sessao: Sessao, id: string, aba: string) {
  const supabase = await criarClienteServidor();
  const { data: a } = await supabase
    .from("alunos")
    .select(
      `*, alunos_enderecos(*), alunos_perfil_esportivo(*, declarada:faixas!alunos_perfil_esportivo_faixa_declarada_id_academia_id_fkey(${FAIXA}), validada:faixas!alunos_perfil_esportivo_faixa_validada_id_academia_id_fkey(${FAIXA})), alunos_objetivos(objetivos_esportivos(nome, ordem))`,
    )
    .eq("id", id)
    .eq("academia_id", sessao.academia.id)
    .maybeSingle();
  if (!a) return null;

  // O aluno já foi conferido acima (existe e é desta academia). O restante é
  // independente: vai ao banco de uma vez só (cada ida e volta custa ~200 ms do
  // Brasil a Oregon). Dados por aba continuam só quando a aba é aberta.
  const [{ data: lista }, foto, { data: vinculos }, { data: autorizacao }] = await Promise.all([
    supabase.from("alunos_listagem").select("idade, menor_idade, whatsapp_contato").eq("id", id).maybeSingle(),
    a.foto_path ? supabase.storage.from("alunos-documentos").createSignedUrl(a.foto_path, 3600) : null,
    supabase
      .from("alunos_responsaveis")
      .select("principal, parentesco, responsaveis(id, nome, cpf, whatsapp, email)")
      .eq("aluno_id", id),
    supabase
      .from("autorizacoes_responsavel")
      .select("status, expira_em, confirmada_em, criado_em")
      .eq("aluno_id", id)
      .order("criado_em", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const um = (v: unknown) => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));
  const pe = um(a.alunos_perfil_esportivo) as Record<string, unknown> | null;
  const fotoUrl: string | null = foto?.data?.signedUrl ?? null;

  const aluno: PerfilAluno = {
    id: a.id,
    nome: a.nome,
    matricula: a.matricula,
    data_nascimento: a.data_nascimento,
    idade: lista?.idade ?? 0,
    menor: Boolean(lista?.menor_idade),
    sexo: a.sexo,
    cpf: a.cpf,
    whatsapp: a.whatsapp,
    whatsapp_contato: lista?.whatsapp_contato ?? null,
    email: a.email,
    situacao: a.situacao,
    situacao_motivo: a.situacao_motivo,
    situacao_alterada_em: a.situacao_alterada_em,
    canal_cadastro: a.canal_cadastro,
    origem_conhecimento: a.origem_conhecimento,
    origem_outro: a.origem_outro,
    observacoes: a.observacoes,
    correcao_solicitada: a.correcao_solicitada,
    correcao_motivo: a.correcao_motivo,
    duplicidade_status: umDe(a.duplicidade_status, ["nenhuma", "suspeita", "descartada"] as const, "nenhuma"),
    duplicado_de: a.duplicado_de,
    autorizacao_responsavel: umDe(a.autorizacao_responsavel, ["nao_aplicavel", "pendente", "confirmada"] as const, "pendente"),
    data_entrada: a.data_entrada,
    criado_em: a.criado_em,
    anonimizado_em: a.anonimizado_em,
    fotoUrl,
    endereco: um(a.alunos_enderecos) as Record<string, string | null> | null,
    esportivo: pe
      ? {
          ja_praticou: Boolean(pe.ja_praticou),
          tempo_experiencia: (pe.tempo_experiencia as string) ?? null,
          academia_anterior: (pe.academia_anterior as string) ?? null,
          faixa_declarada: (pe.declarada as Faixa) ?? null,
          graus_declarados: Number(pe.graus_declarados ?? 0),
          faixa_validada: (pe.validada as Faixa) ?? null,
          graus_validados: pe.graus_validados === null ? null : Number(pe.graus_validados),
          graduacao_validada_em: (pe.graduacao_validada_em as string) ?? null,
          peso_kg: pe.peso_kg === null ? null : Number(pe.peso_kg),
          altura_cm: pe.altura_cm === null ? null : Number(pe.altura_cm),
          objetivo_outro: (pe.objetivo_outro as string) ?? null,
        }
      : null,
    objetivos: ((a.alunos_objetivos ?? []) as unknown as { objetivos_esportivos: { nome: string; ordem: number } | null }[])
      .map((o) => o.objetivos_esportivos)
      .filter((o): o is { nome: string; ordem: number } => Boolean(o))
      .sort((x, y) => x.ordem - y.ordem)
      .map((o) => o.nome),
  };

  // Responsáveis (sempre: alimentam cabeçalho e alertas)
  const responsaveis: Responsavel[] = ((vinculos ?? []) as unknown as {
    principal: boolean;
    parentesco: string | null;
    responsaveis: Omit<Responsavel, "parentesco" | "principal"> | null;
  }[])
    .filter((v) => v.responsaveis)
    .map((v) => ({ ...v.responsaveis!, parentesco: v.parentesco, principal: v.principal }))
    .sort((x, y) => Number(y.principal) - Number(x.principal));

  // Dados por aba (sensíveis só quando a aba é aberta)
  let aceites: Aceite[] = [];
  let arquivos: ArquivoAluno[] = [];
  let historico: EventoHistorico[] = [];
  let observacoes: Observacao[] = [];
  // Atribuída dentro de uma tarefa paralela: o tipo explícito evita que o TS a trate como sempre null.
  let saude = null as Saude;
  let contatos: ContatoEmergencia[] = [];
  let documentosVigentes: { codigo: string; nome: string; obrigatorio: boolean; aplica_a: string }[] = [];
  const ids = new Set<string>();
  // As consultas de cada aba são independentes entre si: rodam em paralelo.
  const tarefas: Promise<void>[] = [];
  const emParalelo = (fn: () => Promise<void>) => tarefas.push(fn());

  if ((aba === "documentos" || aba === "responsaveis" || aba === "visao") && tem(sessao, "alunos.documentos.ver")) {
    emParalelo(async () => {
      const { data } = await supabase
        .from("alunos_aceites")
        .select("id, decisao, aceito_por_tipo, aceito_por_nome, forma_confirmacao, aceito_em, revogado_em, motivo_revogacao, registrado_por, documentos_legais_versoes(versao, provisorio, documentos_legais(nome, codigo))")
        .eq("aluno_id", id)
        .order("aceito_em", { ascending: false });
      aceites = ((data ?? []) as unknown as (Omit<Aceite, "documento" | "codigo" | "versao" | "provisorio"> & {
        documentos_legais_versoes: { versao: number; provisorio: boolean; documentos_legais: { nome: string; codigo: string } | null } | null;
      })[]).map((x) => {
        if (x.registrado_por) ids.add(x.registrado_por);
        return {
          ...x,
          documento: x.documentos_legais_versoes?.documentos_legais?.nome ?? "Documento",
          codigo: x.documentos_legais_versoes?.documentos_legais?.codigo ?? "",
          versao: x.documentos_legais_versoes?.versao ?? 0,
          provisorio: Boolean(x.documentos_legais_versoes?.provisorio),
        };
      });
    });
  }
  if (aba === "documentos" || aba === "responsaveis") {
    emParalelo(async () => {
      const { data } = await supabase
        .from("documentos_legais")
        .select("codigo, nome, obrigatorio, aplica_a")
        .eq("academia_id", sessao.academia.id)
        .eq("ativo", true)
        .order("ordem");
      documentosVigentes = data ?? [];
    });
  }
  if (aba === "documentos" && tem(sessao, "alunos.documentos.ver")) {
    emParalelo(async () => {
      const { data } = await supabase
        .from("alunos_documentos")
        .select("id, titulo, mime_type, tamanho_bytes, criado_em, criado_por")
        .eq("aluno_id", id)
        .is("removido_em", null)
        .order("criado_em", { ascending: false });
      arquivos = data ?? [];
      arquivos.forEach((x) => x.criado_por && ids.add(x.criado_por));
    });
  }
  if (aba === "historico") {
    emParalelo(async () => {
      const { data } = await supabase
        .from("alunos_historico")
        .select("id, tipo, descricao, criado_em, usuario_id")
        .eq("aluno_id", id)
        .order("criado_em", { ascending: false })
        .limit(200);
      (data ?? []).forEach((x) => x.usuario_id && ids.add(x.usuario_id));
      historico = (data ?? []).map((x) => ({ id: x.id, tipo: x.tipo, descricao: x.descricao, criado_em: x.criado_em, usuario: x.usuario_id }));
    });
  }
  if ((aba === "visao" || aba === "historico") && tem(sessao, "alunos.observacoes")) {
    emParalelo(async () => {
      const { data } = await supabase
        .from("alunos_observacoes")
        .select("id, texto, criado_em, criado_por")
        .eq("aluno_id", id)
        .order("criado_em", { ascending: false })
        .limit(50);
      (data ?? []).forEach((x) => x.criado_por && ids.add(x.criado_por));
      observacoes = (data ?? []).map((x) => ({ id: x.id, texto: x.texto, criado_em: x.criado_em, autor: x.criado_por }));
    });
  }
  if (aba === "saude" && tem(sessao, "alunos.saude.ver")) {
    emParalelo(async () => {
      const [s, c] = await Promise.all([
        supabase.from("alunos_saude").select("possui_lesao, lesao_descricao, possui_condicao, condicao_descricao, cuidados_complementares, atualizado_em").eq("aluno_id", id).maybeSingle(),
        supabase.from("alunos_contatos_emergencia").select("id, nome, telefone, relacionamento").eq("aluno_id", id).order("ordem"),
      ]);
      saude = s.data;
      contatos = c.data ?? [];
      await supabase.rpc("registrar_auditoria", {
        p_academia_id: sessao.academia.id,
        p_acao: "saude.visualizada",
        p_entidade: "alunos",
        p_entidade_id: id,
        p_detalhes: {},
      });
    });
  }
  await Promise.all(tarefas);

  const nomes = new Map<string, string>();
  if (ids.size) {
    const { data } = await supabase.rpc("nomes_usuarios", { p_academia_id: sessao.academia.id, p_ids: [...ids] });
    for (const n of (data ?? []) as { id: string; nome: string }[]) nomes.set(n.id, n.nome);
  }
  const nome = (uid: string | null) => (uid ? (nomes.get(uid) ?? "Equipe") : null);

  return {
    aluno,
    responsaveis,
    autorizacao: autorizacao as { status: string; expira_em: string; confirmada_em: string | null; criado_em: string } | null,
    aceites: aceites.map((x) => ({ ...x, registrado_por: nome(x.registrado_por) })),
    arquivos: arquivos.map((x) => ({ ...x, criado_por: nome(x.criado_por) })),
    historico: historico.map((x) => ({ ...x, usuario: x.usuario ? nome(x.usuario) : "Formulário público" })),
    observacoes: observacoes.map((x) => ({ ...x, autor: nome(x.autor) })),
    saude,
    contatos,
    documentosVigentes,
  };
}

export type DadosPerfil = NonNullable<Awaited<ReturnType<typeof carregarPerfil>>>;

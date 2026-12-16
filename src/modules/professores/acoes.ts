"use server";

import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { env } from "@/lib/env";
import { ErroPermissao, exigirPermissao, tem, type Permissao } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { ehUmDe } from "@/lib/supabase/tipos";
import { dentroDoLimite, mensagemErroBanco } from "@/lib/seguranca/requisicao";
import { TIPOS_PERMITIDOS, validarArquivo } from "@/lib/seguranca/arquivos";
import { mascararCpf } from "@/lib/validacao/cpf";
import { mascararTelefone } from "@/lib/validacao/telefone";
import { mascararCep } from "@/lib/validacao/cep";
import { normalizarBusca } from "@/modules/alunos/consultas";
import type { FaixaRef } from "@/modules/alunos/tipos";
import { SITUACOES_PROFESSOR, TIPOS_DOCUMENTO_PROFESSOR, type FuncaoTecnicaRef, type ModalidadeRef } from "./constantes";
import { VALORES_INICIAIS_PROFESSOR, criarSchemaProfessor, montarPayloadProfessor, type ProfessorEntrada } from "./schema";

export type Resultado<T = undefined> = ({ ok: true } & (T extends undefined ? object : { dados: T })) | { ok: false; erro: string };

const uuid = z.uuid();
const BUCKET = "professores-documentos";

async function executar<R>(permissao: Permissao, fn: () => Promise<R>): Promise<R | { ok: false; erro: string }> {
  try {
    await exigirPermissao(permissao);
    return await fn();
  } catch (e) {
    if (e instanceof ErroPermissao) return { ok: false, erro: e.message };
    console.error("[professores] erro inesperado", e instanceof Error ? e.name : "desconhecido");
    return { ok: false, erro: "Não foi possível concluir a operação." };
  }
}

function revalidar(professorId?: string) {
  revalidatePath("/admin/professores");
  revalidatePath("/admin");
  if (professorId) revalidatePath(`/admin/professores/${professorId}`);
}

// ---------------------------------------------------------------------------
// Modal de cadastro e edição
// ---------------------------------------------------------------------------

export type ReferenciasProfessor = {
  faixas: FaixaRef[];
  funcoes: FuncaoTecnicaRef[];
  modalidades: ModalidadeRef[];
  podeVincularAluno: boolean;
};

export type EdicaoProfessor = {
  valores: ProfessorEntrada;
  codigo: string;
  temConta: boolean;
  aluno: { id: string; nome: string; matricula: string | null } | null;
};

async function carregarReferencias(academiaId: string) {
  const supabase = await criarClienteServidor();
  const [f, fn, m] = await Promise.all([
    supabase
      .from("faixas")
      .select("id, codigo, nome, categoria, ordem, cor_principal, cor_secundaria, padrao, cor_ponteira, max_graus, ativa")
      .eq("academia_id", academiaId)
      .order("ordem"),
    supabase.from("funcoes_tecnicas").select("codigo, nome").eq("academia_id", academiaId).eq("ativa", true).order("ordem"),
    supabase.from("modalidades").select("codigo, nome").eq("academia_id", academiaId).eq("ativa", true).order("ordem"),
  ]);
  return {
    faixas: (f.data ?? []) as FaixaRef[],
    funcoes: (fn.data ?? []) as FuncaoTecnicaRef[],
    modalidades: (m.data ?? []) as ModalidadeRef[],
  };
}

const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const um = (v: unknown): Record<string, unknown> | null =>
  (Array.isArray(v) ? (v[0] ?? null) : (v ?? null)) as Record<string, unknown> | null;

/** Referências e (na edição) os dados atuais do professor, no formato do formulário. */
export async function carregarModalProfessor(
  professorId: string | null,
): Promise<{ ok: true; referencias: ReferenciasProfessor; edicao: EdicaoProfessor | null } | { ok: false; erro: string }> {
  try {
    const sessao = await exigirPermissao(professorId ? "professores.editar" : "professores.criar");
    const refs = await carregarReferencias(sessao.academia.id);
    const referencias = { ...refs, podeVincularAluno: tem(sessao, "alunos.ver") };
    if (!professorId) return { ok: true, referencias, edicao: null };
    if (!uuid.safeParse(professorId).success) return { ok: false, erro: "Professor inválido." };

    const supabase = await criarClienteServidor();
    const { data: p } = await supabase
      .from("professores")
      .select(
        "*, funcoes_tecnicas(codigo), professores_perfil_tecnico(*), professores_modalidades(modalidades(codigo)), professores_disponibilidades(dia_semana, hora_inicio, hora_fim)",
      )
      .eq("id", professorId)
      .eq("academia_id", sessao.academia.id)
      .maybeSingle();
    if (!p) return { ok: false, erro: "Professor não encontrado." };
    if (p.situacao === "arquivado") return { ok: false, erro: "Professor arquivado não pode ser editado. Desarquive antes." };

    const t = um(p.professores_perfil_tecnico);
    const mods = ((p.professores_modalidades ?? []) as unknown as { modalidades: { codigo: string } | null }[])
      .map((x) => x.modalidades?.codigo)
      .filter((x): x is string => Boolean(x));
    const disp = ((p.professores_disponibilidades ?? []) as { dia_semana: number; hora_inicio: string; hora_fim: string }[])
      .map((d) => ({ dia: d.dia_semana, inicio: d.hora_inicio.slice(0, 5), fim: d.hora_fim.slice(0, 5) }))
      .sort((a, b) => a.dia - b.dia || a.inicio.localeCompare(b.inicio));

    let aluno: EdicaoProfessor["aluno"] = null;
    if (p.aluno_id && referencias.podeVincularAluno) {
      const { data: a } = await supabase.from("alunos").select("id, nome, matricula").eq("id", p.aluno_id).maybeSingle();
      if (a) aluno = a as EdicaoProfessor["aluno"];
    }

    const valores: ProfessorEntrada = {
      ...VALORES_INICIAIS_PROFESSOR,
      aluno_id: s(p.aluno_id),
      nome: p.nome,
      apelido: s(p.apelido),
      data_nascimento: s(p.data_nascimento),
      sexo: s(p.sexo),
      cpf: p.cpf ? mascararCpf(p.cpf) : "",
      whatsapp: p.whatsapp ? mascararTelefone(p.whatsapp) : "",
      email: s(p.email),
      endereco: {
        cep: p.cep ? mascararCep(p.cep) : "",
        logradouro: s(p.logradouro),
        numero: s(p.numero),
        complemento: s(p.complemento),
        bairro: s(p.bairro),
        cidade: s(p.cidade),
        estado: s(p.estado),
      },
      emergencia: {
        nome: s(p.emergencia_nome),
        telefone: p.emergencia_telefone ? mascararTelefone(p.emergencia_telefone) : "",
        relacao: s(p.emergencia_relacao),
      },
      tecnico: {
        faixa_id: s(t?.faixa_id),
        graus: Number(t?.graus ?? 0),
        data_ultima_graduacao: s(t?.data_ultima_graduacao),
        ano_inicio_jiu_jitsu: s(t?.ano_inicio_jiu_jitsu),
        ano_inicio_professor: s(t?.ano_inicio_professor),
        mestre_graduacao: s(t?.mestre_graduacao),
        equipe_origem: s(t?.equipe_origem),
        federacao: s(t?.federacao),
        registro_federacao: s(t?.registro_federacao),
        certificacoes: s(t?.certificacoes),
        especialidades: s(t?.especialidades),
        historico_esportivo: s(t?.historico_esportivo),
      },
      vinculo: {
        funcao_tecnica: s(um(p.funcoes_tecnicas)?.codigo),
        tipo_vinculo: s(p.tipo_vinculo),
        data_entrada: s(p.data_entrada),
        modalidades: mods,
        publico: s(p.publico),
        observacoes_internas: s(p.observacoes_internas),
        situacao: p.situacao === "inativo" ? "inativo" : "ativo",
      },
      disponibilidade: disp,
    };
    return {
      ok: true,
      referencias,
      edicao: { valores, codigo: p.codigo, temConta: Boolean(p.usuario_id), aluno },
    };
  } catch (e) {
    if (e instanceof ErroPermissao) return { ok: false, erro: e.message };
    return { ok: false, erro: "Não foi possível carregar o cadastro." };
  }
}

export async function salvarProfessor(professorId: string | null, valores: unknown): Promise<Resultado<{ id: string }>> {
  const permissao = professorId ? "professores.editar" : "professores.criar";
  return executar(permissao, async () => {
    if (professorId && !uuid.safeParse(professorId).success) return { ok: false, erro: "Professor inválido." };
    const sessao = await exigirPermissao(permissao);
    const supabase = await criarClienteServidor();
    const { data: faixas } = await supabase.from("faixas").select("id, max_graus").eq("academia_id", sessao.academia.id);
    const v = criarSchemaProfessor({ faixas: faixas ?? [] }).safeParse(valores);
    if (!v.success) return { ok: false, erro: v.error.issues[0]?.message ?? "Confira os campos." };
    const payload = montarPayloadProfessor(v.data);
    if (payload.aluno_id && !uuid.safeParse(payload.aluno_id).success) return { ok: false, erro: "Aluno inválido." };

    const { data, error } = await supabase.rpc("professor_salvar", {
      p_academia_id: sessao.academia.id,
      p_professor_id: professorId,
      p_dados: payload,
    });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    revalidar(data as string);
    return { ok: true, dados: { id: data as string } };
  });
}

// ---------------------------------------------------------------------------
// Professor que também é aluno (vínculo explícito, nunca por semelhança)
// ---------------------------------------------------------------------------

export type AlunoParaVincular = { id: string; nome: string; matricula: string | null; data_nascimento: string };

export async function buscarAlunosParaVincular(termo: string): Promise<Resultado<AlunoParaVincular[]>> {
  return executar("alunos.ver", async () => {
    const sessao = await exigirPermissao("alunos.ver");
    const t = normalizarBusca(termo.slice(0, 80));
    if (t.length < 3) return { ok: true, dados: [] };
    const supabase = await criarClienteServidor();
    const { data } = await supabase
      .from("alunos")
      .select("id, nome, matricula, data_nascimento")
      .eq("academia_id", sessao.academia.id)
      .is("anonimizado_em", null)
      .or(`nome_normalizado.ilike.*${t}*,matricula.ilike.*${t}*`)
      .order("nome_normalizado")
      .limit(8);
    return { ok: true, dados: (data ?? []) as AlunoParaVincular[] };
  });
}

/** Dados pessoais do aluno para preencher o cadastro (a equipe confirma antes). */
export async function dadosAlunoParaProfessor(alunoId: string): Promise<Resultado<Partial<ProfessorEntrada>>> {
  return executar("alunos.ver", async () => {
    if (!uuid.safeParse(alunoId).success) return { ok: false, erro: "Aluno inválido." };
    const sessao = await exigirPermissao("professores.criar");
    const supabase = await criarClienteServidor();
    const [{ data: a }, { data: ja }] = await Promise.all([
      supabase
        .from("alunos")
        .select("id, nome, data_nascimento, sexo, cpf, whatsapp, email, alunos_enderecos(*), alunos_perfil_esportivo(faixa_validada_id, graus_validados)")
        .eq("id", alunoId)
        .eq("academia_id", sessao.academia.id)
        .maybeSingle(),
      supabase.from("professores").select("codigo").eq("aluno_id", alunoId).maybeSingle(),
    ]);
    if (!a) return { ok: false, erro: "Aluno não encontrado." };
    if (ja) return { ok: false, erro: `Este aluno já está cadastrado como professor (${ja.codigo}).` };
    const end = um(a.alunos_enderecos);
    const esp = um(a.alunos_perfil_esportivo);
    return {
      ok: true,
      dados: {
        aluno_id: a.id,
        nome: a.nome,
        data_nascimento: s(a.data_nascimento),
        sexo: s(a.sexo),
        cpf: a.cpf ? mascararCpf(a.cpf) : "",
        whatsapp: a.whatsapp ? mascararTelefone(a.whatsapp) : "",
        email: s(a.email),
        endereco: {
          cep: end?.cep ? mascararCep(String(end.cep)) : "",
          logradouro: s(end?.logradouro),
          numero: s(end?.numero),
          complemento: s(end?.complemento),
          bairro: s(end?.bairro),
          cidade: s(end?.cidade),
          estado: s(end?.estado),
        },
        // Apenas a graduação validada pela equipe é aproveitada.
        ...(esp?.faixa_validada_id
          ? { tecnico: { ...VALORES_INICIAIS_PROFESSOR.tecnico, faixa_id: s(esp.faixa_validada_id), graus: Number(esp.graus_validados ?? 0) } }
          : {}),
      },
    };
  });
}

// ---------------------------------------------------------------------------
// Situação (ativar, inativar, arquivar, desarquivar)
// ---------------------------------------------------------------------------

export async function alterarSituacaoProfessor(professorId: string, situacao: string, motivo?: string): Promise<Resultado> {
  return executar("professores.ver", async () => {
    if (!uuid.safeParse(professorId).success || !ehUmDe(situacao, SITUACOES_PROFESSOR)) {
      return { ok: false, erro: "Dados inválidos." };
    }
    const supabase = await criarClienteServidor();
    // A permissão exata (situação x arquivar) é validada no banco.
    const { error } = await supabase.rpc("professor_alterar_situacao", {
      p_professor_id: professorId,
      p_situacao: situacao,
      p_motivo: motivo?.trim().slice(0, 500) || null,
    });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    revalidar(professorId);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Convite e acesso ao sistema
// ---------------------------------------------------------------------------

export type ResultadoConvite = Resultado<{ estado: "convidado" | "vinculado" | "confirmar_conta"; mensagem: string }>;

/**
 * Convida o professor por e-mail. Se já existir conta com o e-mail, nada é
 * vinculado sem a confirmação explícita de quem convida (`vincularExistente`).
 * Nunca cria senha padrão nem envia senha por e-mail ou WhatsApp.
 */
export async function convidarProfessor(professorId: string, vincularExistente = false): Promise<ResultadoConvite> {
  return executar("professores.convidar", async () => {
    const sessao = await exigirPermissao("professores.convidar");
    if (!uuid.safeParse(professorId).success) return { ok: false, erro: "Professor inválido." };
    const supabase = await criarClienteServidor();
    const { data: p } = await supabase
      .from("professores")
      .select("id, nome, email, situacao, usuario_id, acesso_status")
      .eq("id", professorId)
      .eq("academia_id", sessao.academia.id)
      .maybeSingle();
    if (!p) return { ok: false, erro: "Professor não encontrado." };
    if (p.situacao !== "ativo") return { ok: false, erro: "Somente professores ativos podem receber acesso." };
    if (!p.email) return { ok: false, erro: "Cadastre o e-mail do professor antes de convidar." };
    if (p.usuario_id) return { ok: false, erro: "Este professor já tem conta vinculada." };
    if (!(await dentroDoLimite(`convite:${sessao.usuario.id}`, 20, 3600))) {
      return { ok: false, erro: "Muitos convites em pouco tempo. Aguarde alguns minutos." };
    }

    const { criarClienteAdmin } = await import("@/lib/supabase/admin");
    const admin = criarClienteAdmin();
    const email = String(p.email).toLowerCase();
    const { data: existente } = await admin.from("perfis").select("id").ilike("email", email).maybeSingle();

    if (existente) {
      if (!vincularExistente) {
        return {
          ok: true,
          dados: {
            estado: "confirmar_conta",
            mensagem:
              "Já existe uma conta com este e-mail. Confirme que ela pertence a este professor para liberar o acesso de professor nela, sem criar outra conta.",
          },
        };
      }
      const { error } = await supabase.rpc("professor_vincular_conta", {
        p_professor_id: p.id,
        p_usuario_id: existente.id,
        p_convite_pendente: false,
      });
      if (error) return { ok: false, erro: mensagemErroBanco(error) };
      revalidar(p.id);
      return { ok: true, dados: { estado: "vinculado", mensagem: "Conta existente vinculada. O acesso de professor foi liberado." } };
    }

    const convite = await admin.auth.admin.inviteUserByEmail(email, {
      data: { nome: p.nome },
      redirectTo: `${env.siteUrl}/auth/confirmar`,
    });
    const novoId = convite.data.user?.id ?? null;
    if (convite.error || !novoId) {
      console.error("[professores] falha no convite do Auth", convite.error?.status ?? "sem usuário");
      return { ok: false, erro: "Não foi possível enviar o convite. Verifique o e-mail e o envio de e-mails do Supabase." };
    }
    await admin.from("perfis").update({ nome: p.nome }).eq("id", novoId);

    // O vínculo é gravado com a sessão de quem convida (o banco valida de novo).
    const { error } = await supabase.rpc("professor_vincular_conta", {
      p_professor_id: p.id,
      p_usuario_id: novoId,
      p_convite_pendente: true,
    });
    if (error) {
      // Desfaz a conta recém-criada pelo convite (ainda sem uso) para não deixar conta órfã.
      await admin.auth.admin.deleteUser(novoId);
      return { ok: false, erro: mensagemErroBanco(error) };
    }
    revalidar(p.id);
    return { ok: true, dados: { estado: "convidado", mensagem: "Convite enviado por e-mail." } };
  });
}

export async function reenviarConviteProfessor(professorId: string): Promise<Resultado> {
  return executar("professores.convidar", async () => {
    const sessao = await exigirPermissao("professores.convidar");
    if (!uuid.safeParse(professorId).success) return { ok: false, erro: "Professor inválido." };
    if (!(await dentroDoLimite(`convite:${sessao.usuario.id}`, 20, 3600))) {
      return { ok: false, erro: "Muitos convites em pouco tempo. Aguarde alguns minutos." };
    }
    // Limite por professor: no máximo 3 reenvios por hora.
    if (!(await dentroDoLimite(`convite-professor:${professorId}`, 3, 3600))) {
      return { ok: false, erro: "O convite deste professor foi reenviado há pouco. Aguarde antes de tentar de novo." };
    }
    const supabase = await criarClienteServidor();
    const { data: p } = await supabase.from("professores").select("usuario_id").eq("id", professorId).maybeSingle();
    if (!p?.usuario_id) return { ok: false, erro: "Não há convite pendente para reenviar." };

    const { criarClienteAdmin } = await import("@/lib/supabase/admin");
    const admin = criarClienteAdmin();
    const { data: u } = await admin.auth.admin.getUserById(p.usuario_id);
    if (u.user?.last_sign_in_at) return { ok: false, erro: "O professor já acessou o sistema. Se esqueceu a senha, use a recuperação de senha." };

    const { data: email, error } = await supabase.rpc("professor_registrar_reenvio", { p_professor_id: professorId });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    if (!email) return { ok: false, erro: "Não há convite pendente para reenviar." };
    const r = await admin.auth.admin.inviteUserByEmail(String(email), { redirectTo: `${env.siteUrl}/auth/confirmar` });
    if (r.error) return { ok: false, erro: "Não foi possível reenviar agora. Tente novamente em alguns minutos." };
    revalidar(professorId);
    return { ok: true };
  });
}

export async function definirAcessoProfessor(professorId: string, acao: "suspender" | "reativar"): Promise<Resultado> {
  return executar("professores.acessos", async () => {
    if (!uuid.safeParse(professorId).success || !["suspender", "reativar"].includes(acao)) {
      return { ok: false, erro: "Dados inválidos." };
    }
    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("professor_definir_acesso", { p_professor_id: professorId, p_acao: acao });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    revalidar(professorId);
    return { ok: true };
  });
}

const schemaPermissoes = z.object({
  concedidas: z.array(z.string().regex(/^[a-z_.]{3,60}$/)).max(30),
  revogadas: z.array(z.string().regex(/^[a-z_.]{3,60}$/)).max(30),
});

export async function definirPermissoesProfessor(professorId: string, entrada: unknown): Promise<Resultado> {
  return executar("professores.acessos", async () => {
    const v = schemaPermissoes.safeParse(entrada);
    if (!uuid.safeParse(professorId).success || !v.success) return { ok: false, erro: "Dados inválidos." };
    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("professor_definir_permissoes", {
      p_professor_id: professorId,
      p_concedidas: v.data.concedidas,
      p_revogadas: v.data.revogadas,
    });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    revalidar(professorId);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Documentos (Storage privado) e foto
// ---------------------------------------------------------------------------

const TIPOS_DOC = TIPOS_DOCUMENTO_PROFESSOR.map((t) => t.valor) as string[];

export async function enviarDocumentoProfessor(professorId: string, formData: FormData): Promise<Resultado> {
  return executar("professores.documentos", async () => {
    const sessao = await exigirPermissao("professores.documentos");
    if (!uuid.safeParse(professorId).success) return { ok: false, erro: "Professor inválido." };
    const titulo = String(formData.get("titulo") ?? "").trim().slice(0, 150);
    const tipo = String(formData.get("tipo") ?? "outro");
    if (titulo.length < 2) return { ok: false, erro: "Informe um título para o arquivo." };
    if (!TIPOS_DOC.includes(tipo)) return { ok: false, erro: "Tipo de documento inválido." };
    const arquivo = await validarArquivo(formData.get("arquivo"));
    if (typeof arquivo === "string") return { ok: false, erro: arquivo };
    const caminho = `${sessao.academia.id}/${professorId}/${randomUUID()}.${TIPOS_PERMITIDOS[arquivo.type]}`;
    const supabase = await criarClienteServidor();
    const up = await supabase.storage.from(BUCKET).upload(caminho, arquivo, { contentType: arquivo.type, upsert: false });
    if (up.error) return { ok: false, erro: "Não foi possível enviar o arquivo." };
    const { error } = await supabase.rpc("professor_registrar_documento", {
      p_professor_id: professorId,
      p_tipo: tipo,
      p_titulo: titulo,
      p_storage_path: caminho,
      p_mime_type: arquivo.type,
      p_tamanho: arquivo.size,
    });
    if (error) {
      await supabase.storage.from(BUCKET).remove([caminho]);
      return { ok: false, erro: mensagemErroBanco(error) };
    }
    revalidar(professorId);
    return { ok: true };
  });
}

export async function removerDocumentoProfessor(professorId: string, documentoId: string): Promise<Resultado> {
  return executar("professores.documentos", async () => {
    if (!uuid.safeParse(documentoId).success) return { ok: false, erro: "Arquivo inválido." };
    const supabase = await criarClienteServidor();
    const { error } = await supabase.rpc("professor_remover_documento", { p_documento_id: documentoId });
    if (error) return { ok: false, erro: mensagemErroBanco(error) };
    // O arquivo físico é mantido (exclusão lógica, para auditoria).
    revalidar(professorId);
    return { ok: true };
  });
}

/** URL temporária (5 minutos) para abrir um documento privado. */
export async function urlDocumentoProfessor(documentoId: string): Promise<Resultado<{ url: string }>> {
  return executar("professores.documentos", async () => {
    const sessao = await exigirPermissao("professores.documentos");
    if (!uuid.safeParse(documentoId).success) return { ok: false, erro: "Arquivo inválido." };
    const supabase = await criarClienteServidor();
    const { data: doc } = await supabase
      .from("professores_documentos")
      .select("storage_path, professor_id")
      .eq("id", documentoId)
      .is("removido_em", null)
      .maybeSingle();
    if (!doc) return { ok: false, erro: "Arquivo não encontrado." };
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(doc.storage_path, 300);
    if (error || !data) return { ok: false, erro: "Não foi possível abrir o arquivo." };
    await supabase.rpc("registrar_auditoria", {
      p_academia_id: sessao.academia.id,
      p_acao: "professor.documento_visualizado",
      p_entidade: "professores_documentos",
      p_entidade_id: documentoId,
      p_detalhes: { professor_id: doc.professor_id },
    });
    return { ok: true, dados: { url: data.signedUrl } };
  });
}

export async function definirFotoProfessor(professorId: string, formData: FormData): Promise<Resultado> {
  return executar("professores.editar", async () => {
    const sessao = await exigirPermissao("professores.editar");
    if (!uuid.safeParse(professorId).success) return { ok: false, erro: "Professor inválido." };
    const remover = formData.get("remover") === "1";
    const supabase = await criarClienteServidor();
    let caminho: string | null = null;
    if (!remover) {
      const arquivo = await validarArquivo(formData.get("arquivo"), true);
      if (typeof arquivo === "string") return { ok: false, erro: arquivo };
      if (arquivo.size > 3 * 1024 * 1024) return { ok: false, erro: "A foto deve ter no máximo 3 MB." };
      caminho = `${sessao.academia.id}/${professorId}/foto-${randomUUID()}.${TIPOS_PERMITIDOS[arquivo.type]}`;
      const up = await supabase.storage.from(BUCKET).upload(caminho, arquivo, { contentType: arquivo.type });
      if (up.error) return { ok: false, erro: "Não foi possível enviar a foto." };
    }
    const { data: anterior, error } = await supabase.rpc("professor_definir_foto", {
      p_professor_id: professorId,
      p_storage_path: caminho,
    });
    if (error) {
      if (caminho) await supabase.storage.from(BUCKET).remove([caminho]);
      return { ok: false, erro: mensagemErroBanco(error) };
    }
    if (anterior) await supabase.storage.from(BUCKET).remove([anterior as string]);
    revalidar(professorId);
    return { ok: true };
  });
}

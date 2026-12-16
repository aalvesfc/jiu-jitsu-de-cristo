"use server";

import { z } from "zod";
import { exigirPermissao, ErroPermissao, tem } from "@/lib/auth/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { formatarDataBr } from "@/lib/validacao/idade";
import { mascararCpf } from "@/lib/validacao/cpf";
import { mascararTelefone } from "@/lib/validacao/telefone";
import { mascararCep } from "@/lib/validacao/cep";
import { VALORES_INICIAIS, type CadastroEntrada } from "./schema-cadastro";
import type { DocumentoVigente, FaixaRef, ObjetivoRef } from "./tipos";

export type ReferenciasAdmin = {
  faixas: FaixaRef[];
  objetivos: ObjetivoRef[];
  documentos: Pick<DocumentoVigente, "codigo" | "nome" | "obrigatorio" | "aplica_a" | "aceite_menor_por">[];
  podeSaude: boolean;
  podeValidarGraduacao: boolean;
  podeAprovar: boolean;
  podeObservar: boolean;
};

export type DadosEdicao = {
  valores: CadastroEntrada;
  graduacaoValidada: { faixa_id: string; graus: number } | null;
  responsavelId: string | null;
};

async function referencias(academiaId: string): Promise<Omit<ReferenciasAdmin, "podeSaude" | "podeValidarGraduacao" | "podeAprovar" | "podeObservar">> {
  const supabase = await criarClienteServidor();
  const [f, o, d] = await Promise.all([
    supabase
      .from("faixas")
      .select("id, codigo, nome, categoria, ordem, cor_principal, cor_secundaria, padrao, cor_ponteira, max_graus, ativa")
      .eq("academia_id", academiaId)
      .order("ordem"),
    supabase.from("objetivos_esportivos").select("id, codigo, nome").eq("academia_id", academiaId).eq("ativo", true).order("ordem"),
    supabase
      .from("documentos_legais")
      .select("codigo, nome, obrigatorio, aplica_a, aceite_menor_por")
      .eq("academia_id", academiaId)
      .eq("ativo", true)
      .order("ordem"),
  ]);
  return {
    faixas: (f.data ?? []) as FaixaRef[],
    objetivos: (o.data ?? []) as ObjetivoRef[],
    documentos: (d.data ?? []) as ReferenciasAdmin["documentos"],
  };
}

/** Referências e (na edição) os dados atuais do aluno, já no formato do formulário. */
export async function carregarModalAluno(
  alunoId: string | null,
): Promise<{ ok: true; referencias: ReferenciasAdmin; edicao: DadosEdicao | null } | { ok: false; erro: string }> {
  try {
    const sessao = await exigirPermissao(alunoId ? "alunos.editar" : "alunos.criar");
    const refs = await referencias(sessao.academia.id);
    const permissoes = {
      podeSaude: tem(sessao, "alunos.saude.editar"),
      podeValidarGraduacao: tem(sessao, "graduacao.validar"),
      podeAprovar: tem(sessao, "alunos.aprovar"),
      podeObservar: tem(sessao, "alunos.observacoes"),
    };
    if (!alunoId) return { ok: true, referencias: { ...refs, ...permissoes }, edicao: null };
    if (!z.string().uuid().safeParse(alunoId).success) return { ok: false, erro: "Aluno inválido." };

    const supabase = await criarClienteServidor();
    const { data: a } = await supabase
      .from("alunos")
      .select(
        "id, nome, data_nascimento, sexo, cpf, whatsapp, email, origem_conhecimento, origem_outro, observacoes, alunos_enderecos(*), alunos_perfil_esportivo(*), alunos_objetivos(objetivo_id), alunos_responsaveis(principal, parentesco, responsaveis(id, nome, cpf, whatsapp, email))",
      )
      .eq("id", alunoId)
      .maybeSingle();
    if (!a) return { ok: false, erro: "Aluno não encontrado." };

    let saude: Record<string, unknown> | null = null;
    let emergencia: Record<string, unknown> | null = null;
    if (permissoes.podeSaude) {
      const [s, e] = await Promise.all([
        supabase.from("alunos_saude").select("*").eq("aluno_id", alunoId).maybeSingle(),
        supabase.from("alunos_contatos_emergencia").select("*").eq("aluno_id", alunoId).order("ordem").limit(1).maybeSingle(),
      ]);
      saude = s.data;
      emergencia = e.data;
    }

    const um = (v: unknown): Record<string, unknown> | null =>
      (Array.isArray(v) ? (v[0] ?? null) : (v ?? null)) as Record<string, unknown> | null;
    const end = um(a.alunos_enderecos);
    const esp = um(a.alunos_perfil_esportivo);
    const vinculos = (a.alunos_responsaveis ?? []) as unknown as {
      principal: boolean;
      parentesco: string | null;
      responsaveis: { id: string; nome: string; cpf: string | null; whatsapp: string | null; email: string | null } | null;
    }[];
    const vinc = vinculos.sort((x, y) => Number(y.principal) - Number(x.principal))[0];
    const resp = vinc?.responsaveis ?? null;
    const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));

    const valores: CadastroEntrada = {
      ...VALORES_INICIAIS,
      nome: a.nome,
      data_nascimento: formatarDataBr(a.data_nascimento),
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
      esportivo: {
        ja_praticou: esp ? (esp.ja_praticou ? "sim" : "nao") : "",
        tempo_experiencia: s(esp?.tempo_experiencia),
        academia_anterior: s(esp?.academia_anterior),
        faixa_id: esp?.ja_praticou ? s(esp.faixa_declarada_id) : "",
        graus: esp?.ja_praticou ? Number(esp.graus_declarados ?? 0) : 0,
        peso_kg: esp?.peso_kg ? String(esp.peso_kg).replace(".", ",") : "",
        altura_cm: s(esp?.altura_cm),
        objetivos: ((a.alunos_objetivos ?? []) as { objetivo_id: string }[]).map((o) => o.objetivo_id),
        objetivo_outro: s(esp?.objetivo_outro),
      },
      saude: saude
        ? {
            possui_lesao: saude.possui_lesao ? "sim" : "nao",
            lesao_descricao: s(saude.lesao_descricao),
            possui_condicao: saude.possui_condicao ? "sim" : "nao",
            condicao_descricao: s(saude.condicao_descricao),
            cuidados_complementares: s(saude.cuidados_complementares),
          }
        : VALORES_INICIAIS.saude,
      emergencia: emergencia
        ? { nome: s(emergencia.nome), telefone: mascararTelefone(s(emergencia.telefone)), relacionamento: s(emergencia.relacionamento) }
        : VALORES_INICIAIS.emergencia,
      responsavel: resp
        ? {
            nome: resp.nome,
            cpf: resp.cpf ? mascararCpf(resp.cpf) : "",
            whatsapp: resp.whatsapp ? mascararTelefone(resp.whatsapp) : "",
            email: s(resp.email),
            parentesco: s(vinc?.parentesco),
          }
        : VALORES_INICIAIS.responsavel,
      origem_conhecimento: s(a.origem_conhecimento),
      origem_outro: s(a.origem_outro),
      observacoes: s(a.observacoes),
    };
    return {
      ok: true,
      referencias: { ...refs, ...permissoes },
      edicao: {
        valores,
        graduacaoValidada: esp?.faixa_validada_id
          ? { faixa_id: String(esp.faixa_validada_id), graus: Number(esp.graus_validados ?? 0) }
          : null,
        responsavelId: resp?.id ?? null,
      },
    };
  } catch (e) {
    if (e instanceof ErroPermissao) return { ok: false, erro: e.message };
    return { ok: false, erro: "Não foi possível carregar o cadastro." };
  }
}

import { z } from "zod";
import { cpfValido, somenteDigitos } from "@/lib/validacao/cpf";
import { normalizarTelefone } from "@/lib/validacao/telefone";
import { calcularIdade, dataBrParaISO, dataFutura, hojeISO } from "@/lib/validacao/idade";
import { ESTADOS, ORIGENS, SEXOS, TEMPOS_EXPERIENCIA } from "./constantes";
import type { DocumentoVigente, FaixaRef } from "./tipos";

const texto = (max: number) => z.string().trim().max(max, `Use no máximo ${max} caracteres.`);
const opcional = (max: number) => texto(max).optional().default("");
const simNao = z.enum(["sim", "nao", ""]).default("");

const umDe = (valores: readonly string[]) =>
  z
    .string()
    .refine((v) => v === "" || valores.includes(v), "Opção inválida.")
    .default("");

const valoresSexo = SEXOS.map((s) => s.valor);
const valoresOrigem = ORIGENS.map((s) => s.valor);
const valoresTempo = TEMPOS_EXPERIENCIA.map((s) => s.valor);

export const schemaBaseCadastro = z.object({
  nome: texto(150),
  data_nascimento: z.string().trim(),
  sexo: umDe(valoresSexo),
  cpf: opcional(14),
  whatsapp: opcional(20),
  email: opcional(150),
  endereco: z
    .object({
      cep: opcional(9),
      logradouro: opcional(200),
      numero: opcional(20),
      complemento: opcional(100),
      bairro: opcional(100),
      cidade: opcional(100),
      estado: umDe(ESTADOS),
    })
    .default({ cep: "", logradouro: "", numero: "", complemento: "", bairro: "", cidade: "", estado: "" }),
  esportivo: z.object({
    ja_praticou: simNao,
    tempo_experiencia: umDe(valoresTempo),
    academia_anterior: opcional(150),
    faixa_id: opcional(40),
    graus: z.coerce.number().int().min(0).max(10).default(0),
    peso_kg: opcional(6),
    altura_cm: opcional(3),
    objetivos: z.array(z.string()).max(20).default([]),
    objetivo_outro: opcional(200),
  }),
  saude: z.object({
    possui_lesao: simNao,
    lesao_descricao: opcional(1000),
    possui_condicao: simNao,
    condicao_descricao: opcional(1000),
    cuidados_complementares: opcional(1000),
  }),
  emergencia: z.object({
    nome: opcional(150),
    telefone: opcional(20),
    relacionamento: opcional(60),
  }),
  responsavel: z.object({
    nome: opcional(150),
    cpf: opcional(14),
    whatsapp: opcional(20),
    email: opcional(150),
    parentesco: opcional(60),
  }),
  origem_conhecimento: umDe(valoresOrigem),
  origem_outro: opcional(200),
  observacoes: opcional(2000),
  aceites: z.array(z.string()).default([]),
  uso_imagem: z.boolean().default(false),
  aceito_por_nome: opcional(150),
});

export type CadastroEntrada = z.input<typeof schemaBaseCadastro>;
export type CadastroValores = z.output<typeof schemaBaseCadastro>;

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

type Contexto = {
  faixas: Pick<FaixaRef, "id" | "max_graus" | "nome">[];
  documentos: Pick<DocumentoVigente, "codigo" | "nome" | "obrigatorio" | "aplica_a" | "aceite_menor_por">[];
  /** publico: exige aceites no formulário; admin: aceites são registrados à parte. */
  modo: "publico" | "admin";
  /** admin sem permissão de saúde: não valida a etapa de saúde. */
  incluirSaude?: boolean;
  hoje?: string;
};

/** Regras condicionais do cadastro (idade, menor, faixa, aceites...). */
export function criarSchemaCadastro(ctx: Contexto) {
  const hoje = ctx.hoje ?? hojeISO();
  return schemaBaseCadastro.superRefine((v, c) => {
    const erro = (path: (string | number)[], message: string) => c.addIssue({ code: "custom", path, message });

    // Dados pessoais
    if (v.nome.length < 3) erro(["nome"], "Informe o nome completo.");
    else if (v.nome.split(/\s+/).filter(Boolean).length < 2) erro(["nome"], "Informe nome e sobrenome.");

    const iso = dataBrParaISO(v.data_nascimento);
    let menor = false;
    if (!v.data_nascimento) erro(["data_nascimento"], "Informe a data de nascimento.");
    else if (!iso) erro(["data_nascimento"], "Data inválida. Use DD/MM/AAAA.");
    else if (dataFutura(iso, hoje)) erro(["data_nascimento"], "A data de nascimento não pode ser futura.");
    else {
      const idade = calcularIdade(iso, hoje) ?? 0;
      if (idade > 110) erro(["data_nascimento"], "Confira o ano de nascimento.");
      if (idade < 3) erro(["data_nascimento"], "Idade mínima: 3 anos.");
      menor = idade < 18;
    }

    if (v.cpf && !cpfValido(v.cpf)) erro(["cpf"], "CPF inválido.");
    if (v.whatsapp && !normalizarTelefone(v.whatsapp)) erro(["whatsapp"], "Número inválido. Inclua o DDD.");
    if (!menor && !v.whatsapp) erro(["whatsapp"], "Informe o WhatsApp.");
    if (v.email && !EMAIL.test(v.email)) erro(["email"], "E-mail inválido.");

    // Endereço
    if (v.endereco.cep && somenteDigitos(v.endereco.cep).length !== 8) erro(["endereco", "cep"], "CEP inválido.");

    // Perfil esportivo
    if (!v.esportivo.ja_praticou) erro(["esportivo", "ja_praticou"], "Responda se já praticou Jiu-Jitsu.");
    if (v.esportivo.ja_praticou === "sim") {
      if (!v.esportivo.faixa_id) erro(["esportivo", "faixa_id"], "Selecione a faixa atual.");
      const faixa = ctx.faixas.find((f) => f.id === v.esportivo.faixa_id);
      if (v.esportivo.faixa_id && !faixa) erro(["esportivo", "faixa_id"], "Faixa inválida.");
      if (faixa && v.esportivo.graus > faixa.max_graus) {
        erro(["esportivo", "graus"], `A faixa ${faixa.nome} permite até ${faixa.max_graus} grau(s).`);
      }
    }
    if (v.esportivo.peso_kg) {
      const p = Number(v.esportivo.peso_kg.replace(",", "."));
      if (!Number.isFinite(p) || p < 10 || p > 300) erro(["esportivo", "peso_kg"], "Peso entre 10 e 300 kg.");
    }
    if (v.esportivo.altura_cm) {
      const a = Number(v.esportivo.altura_cm);
      if (!Number.isInteger(a) || a < 50 || a > 250) erro(["esportivo", "altura_cm"], "Altura entre 50 e 250 cm.");
    }

    // Saúde e emergência
    if (ctx.incluirSaude !== false) {
      if (!v.saude.possui_lesao) erro(["saude", "possui_lesao"], "Responda esta pergunta.");
      if (!v.saude.possui_condicao) erro(["saude", "possui_condicao"], "Responda esta pergunta.");
      if (v.saude.possui_lesao === "sim" && !v.saude.lesao_descricao) {
        erro(["saude", "lesao_descricao"], "Descreva brevemente a lesão ou restrição.");
      }
      if (v.saude.possui_condicao === "sim" && !v.saude.condicao_descricao) {
        erro(["saude", "condicao_descricao"], "Descreva brevemente os cuidados necessários.");
      }
      const temNome = Boolean(v.emergencia.nome);
      const temTel = Boolean(v.emergencia.telefone);
      if (temNome !== temTel) {
        if (!temNome) erro(["emergencia", "nome"], "Informe o nome do contato.");
        if (!temTel) erro(["emergencia", "telefone"], "Informe o telefone do contato.");
      }
      if (temTel && !normalizarTelefone(v.emergencia.telefone)) erro(["emergencia", "telefone"], "Telefone inválido.");
    }

    // Responsável legal (menores)
    if (menor) {
      if (!v.responsavel.nome || v.responsavel.nome.split(/\s+/).filter(Boolean).length < 2) {
        erro(["responsavel", "nome"], "Informe o nome completo do responsável.");
      }
      if (!v.responsavel.whatsapp) erro(["responsavel", "whatsapp"], "Informe o WhatsApp do responsável.");
      if (!v.responsavel.parentesco) erro(["responsavel", "parentesco"], "Informe o grau de parentesco.");
    }
    if (v.responsavel.whatsapp && !normalizarTelefone(v.responsavel.whatsapp)) {
      erro(["responsavel", "whatsapp"], "Número inválido. Inclua o DDD.");
    }
    if (v.responsavel.cpf && !cpfValido(v.responsavel.cpf)) erro(["responsavel", "cpf"], "CPF inválido.");
    if (v.responsavel.email && !EMAIL.test(v.responsavel.email)) erro(["responsavel", "email"], "E-mail inválido.");

    if (v.origem_conhecimento === "outros" && !v.origem_outro) erro(["origem_outro"], "Conte como conheceu o CJJ.");

    // Termos (formulário público)
    if (ctx.modo === "publico") {
      const exigidos = documentosParaQuemPreenche(ctx.documentos, menor).filter((d) => d.obrigatorio);
      const faltando = exigidos.filter((d) => !v.aceites.includes(d.codigo));
      if (faltando.length) erro(["aceites"], `Confirme: ${faltando.map((d) => d.nome).join(", ")}.`);
      if (menor && !v.aceito_por_nome) erro(["aceito_por_nome"], "Informe o nome de quem está preenchendo.");
    }
  });
}

/**
 * Documentos que quem preenche o formulário aceita. Para menores, os que
 * dependem do responsável legal são confirmados depois, pelo link enviado a ele.
 */
export function documentosParaQuemPreenche<T extends Pick<DocumentoVigente, "aplica_a" | "aceite_menor_por">>(
  documentos: T[],
  menor: boolean,
): T[] {
  return documentos.filter((d) => {
    if (d.aplica_a === "menores" && !menor) return false;
    if (menor && d.aceite_menor_por === "responsavel") return false;
    return true;
  });
}

/** Converte os valores do formulário no payload aceito pelas funções do banco. */
export function montarPayload(v: CadastroValores) {
  const iso = dataBrParaISO(v.data_nascimento);
  const jaPraticou = v.esportivo.ja_praticou === "sim";
  return {
    nome: v.nome.replace(/\s+/g, " ").trim(),
    data_nascimento: iso,
    sexo: v.sexo || null,
    cpf: somenteDigitos(v.cpf) || null,
    whatsapp: normalizarTelefone(v.whatsapp),
    email: v.email.toLowerCase() || null,
    endereco: {
      cep: somenteDigitos(v.endereco.cep) || null,
      logradouro: v.endereco.logradouro || null,
      numero: v.endereco.numero || null,
      complemento: v.endereco.complemento || null,
      bairro: v.endereco.bairro || null,
      cidade: v.endereco.cidade || null,
      estado: v.endereco.estado || null,
    },
    esportivo: {
      ja_praticou: jaPraticou,
      tempo_experiencia: jaPraticou ? v.esportivo.tempo_experiencia || null : null,
      academia_anterior: jaPraticou ? v.esportivo.academia_anterior || null : null,
      faixa_id: jaPraticou ? v.esportivo.faixa_id || null : null,
      graus: jaPraticou ? v.esportivo.graus : 0,
      peso_kg: v.esportivo.peso_kg ? Number(v.esportivo.peso_kg.replace(",", ".")) : null,
      altura_cm: v.esportivo.altura_cm ? Number(v.esportivo.altura_cm) : null,
      objetivos: v.esportivo.objetivos,
      objetivo_outro: v.esportivo.objetivo_outro || null,
    },
    saude: {
      possui_lesao: v.saude.possui_lesao === "sim",
      lesao_descricao: v.saude.possui_lesao === "sim" ? v.saude.lesao_descricao || null : null,
      possui_condicao: v.saude.possui_condicao === "sim",
      condicao_descricao: v.saude.possui_condicao === "sim" ? v.saude.condicao_descricao || null : null,
      cuidados_complementares: v.saude.cuidados_complementares || null,
    },
    emergencia: {
      nome: v.emergencia.nome || null,
      telefone: normalizarTelefone(v.emergencia.telefone),
      relacionamento: v.emergencia.relacionamento || null,
    },
    responsavel: {
      nome: v.responsavel.nome || null,
      cpf: somenteDigitos(v.responsavel.cpf) || null,
      whatsapp: normalizarTelefone(v.responsavel.whatsapp),
      email: v.responsavel.email.toLowerCase() || null,
      parentesco: v.responsavel.parentesco || null,
    },
    origem_conhecimento: v.origem_conhecimento || null,
    origem_outro: v.origem_conhecimento === "outros" ? v.origem_outro || null : null,
    observacoes: v.observacoes || null,
    aceites: v.aceites,
    uso_imagem: v.uso_imagem,
    aceito_por_nome: v.aceito_por_nome || null,
  };
}

export type PayloadCadastro = ReturnType<typeof montarPayload>;

export const VALORES_INICIAIS: CadastroEntrada = {
  nome: "",
  data_nascimento: "",
  sexo: "",
  cpf: "",
  whatsapp: "",
  email: "",
  endereco: { cep: "", logradouro: "", numero: "", complemento: "", bairro: "", cidade: "", estado: "" },
  esportivo: {
    ja_praticou: "",
    tempo_experiencia: "",
    academia_anterior: "",
    faixa_id: "",
    graus: 0,
    peso_kg: "",
    altura_cm: "",
    objetivos: [],
    objetivo_outro: "",
  },
  saude: {
    possui_lesao: "",
    lesao_descricao: "",
    possui_condicao: "",
    condicao_descricao: "",
    cuidados_complementares: "",
  },
  emergencia: { nome: "", telefone: "", relacionamento: "" },
  responsavel: { nome: "", cpf: "", whatsapp: "", email: "", parentesco: "" },
  origem_conhecimento: "",
  origem_outro: "",
  observacoes: "",
  aceites: [],
  uso_imagem: false,
  aceito_por_nome: "",
};

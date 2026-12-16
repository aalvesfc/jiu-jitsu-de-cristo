import { z } from "zod";
import { cpfValido, somenteDigitos } from "@/lib/validacao/cpf";
import { normalizarTelefone } from "@/lib/validacao/telefone";
import { hojeISO, parseDataISO } from "@/lib/validacao/idade";
import { ESTADOS, SEXOS } from "@/modules/alunos/constantes";
import { DIAS_SEMANA, PUBLICOS, TIPOS_VINCULO } from "./constantes";

const texto = (max: number) => z.string().trim().max(max, `Use no máximo ${max} caracteres.`);
const opcional = (max: number) => texto(max).optional().default("");
const umDe = (valores: readonly string[]) =>
  z
    .string()
    .refine((v) => v === "" || valores.includes(v), "Opção inválida.")
    .default("");

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export const schemaIntervalo = z.object({
  dia: z.coerce.number().int().min(1).max(7),
  inicio: z.string().regex(HORA, "Horário inválido."),
  fim: z.string().regex(HORA, "Horário inválido."),
});
export type Intervalo = z.infer<typeof schemaIntervalo>;

export const schemaBaseProfessor = z.object({
  aluno_id: opcional(40),
  nome: texto(150),
  apelido: opcional(60),
  data_nascimento: z.string().trim(),
  sexo: umDe(SEXOS.map((s) => s.valor)),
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
  emergencia: z
    .object({ nome: opcional(150), telefone: opcional(20), relacao: opcional(60) })
    .default({ nome: "", telefone: "", relacao: "" }),
  tecnico: z.object({
    faixa_id: opcional(40),
    graus: z.coerce.number().int().min(0).max(10).default(0),
    data_ultima_graduacao: opcional(10),
    ano_inicio_jiu_jitsu: opcional(4),
    ano_inicio_professor: opcional(4),
    mestre_graduacao: opcional(150),
    equipe_origem: opcional(150),
    federacao: opcional(150),
    registro_federacao: opcional(60),
    certificacoes: opcional(2000),
    especialidades: opcional(1000),
    historico_esportivo: opcional(4000),
  }),
  vinculo: z.object({
    funcao_tecnica: opcional(40),
    tipo_vinculo: umDe(TIPOS_VINCULO.map((t) => t.valor)),
    data_entrada: opcional(10),
    modalidades: z.array(z.string().max(40)).max(20).default([]),
    publico: umDe(PUBLICOS.map((p) => p.valor)),
    observacoes_internas: opcional(2000),
    situacao: z.enum(["ativo", "inativo"]).default("ativo"),
  }),
  disponibilidade: z.array(schemaIntervalo).max(70, "Muitos horários cadastrados.").default([]),
});

export type ProfessorEntrada = z.input<typeof schemaBaseProfessor>;
export type ProfessorValores = z.output<typeof schemaBaseProfessor>;

const nomeDia = (d: number) => DIAS_SEMANA.find((x) => x.valor === d)?.rotulo.toLowerCase() ?? "";

/**
 * Confere a disponibilidade: fim depois do início e nenhum intervalo
 * sobreposto no mesmo dia. Retorna a mensagem do primeiro problema.
 */
export function problemaDisponibilidade(itens: Intervalo[]): { indice: number; mensagem: string } | null {
  for (let i = 0; i < itens.length; i++) {
    const a = itens[i];
    if (!HORA.test(a.inicio) || !HORA.test(a.fim)) return { indice: i, mensagem: "Informe o horário inicial e o final." };
    if (a.fim <= a.inicio) return { indice: i, mensagem: "O horário final deve ser depois do inicial." };
    for (let j = 0; j < i; j++) {
      const b = itens[j];
      if (a.dia === b.dia && a.inicio < b.fim && b.inicio < a.fim) {
        return { indice: i, mensagem: `Há horários sobrepostos em ${nomeDia(a.dia)}.` };
      }
    }
  }
  return null;
}

/** Schema com as regras que dependem das referências (faixas) e da data de hoje. */
export function criarSchemaProfessor(ctx: { faixas: { id: string; max_graus: number }[]; hoje?: string }) {
  const hoje = ctx.hoje ?? hojeISO();
  const anoAtual = Number(hoje.slice(0, 4));
  return schemaBaseProfessor.superRefine((v, c) => {
    const erro = (path: (string | number)[], message: string) => c.addIssue({ code: "custom", path, message });

    if (v.nome.split(/\s+/).filter(Boolean).length < 2 || v.nome.length < 5) erro(["nome"], "Informe o nome completo.");
    const nasc = parseDataISO(v.data_nascimento);
    if (!nasc) erro(["data_nascimento"], "Informe a data de nascimento.");
    else if (v.data_nascimento > hoje) erro(["data_nascimento"], "A data de nascimento não pode ser futura.");
    else if (v.data_nascimento < "1900-01-02") erro(["data_nascimento"], "Data de nascimento inválida.");
    if (v.cpf && !cpfValido(v.cpf)) erro(["cpf"], "CPF inválido.");
    if (!v.whatsapp) erro(["whatsapp"], "Informe o WhatsApp.");
    else if (!normalizarTelefone(v.whatsapp)) erro(["whatsapp"], "WhatsApp inválido. Use DDD e número.");
    if (v.email && !EMAIL.test(v.email)) erro(["email"], "E-mail inválido.");
    if (v.endereco.cep && somenteDigitos(v.endereco.cep).length !== 8) erro(["endereco", "cep"], "CEP inválido.");

    const em = v.emergencia;
    if (em.nome && !em.telefone) erro(["emergencia", "telefone"], "Informe o telefone do contato de emergência.");
    if (em.telefone && !normalizarTelefone(em.telefone)) erro(["emergencia", "telefone"], "Telefone inválido.");
    if (em.telefone && !em.nome) erro(["emergencia", "nome"], "Informe o nome do contato de emergência.");

    const t = v.tecnico;
    if (t.faixa_id) {
      const f = ctx.faixas.find((x) => x.id === t.faixa_id);
      if (!f) erro(["tecnico", "faixa_id"], "Faixa inválida.");
      else if (t.graus > f.max_graus) {
        erro(["tecnico", "graus"], f.max_graus === 0 ? "Esta faixa não tem graus." : `Esta faixa permite no máximo ${f.max_graus} grau(s).`);
      }
    }
    if (t.data_ultima_graduacao) {
      if (!parseDataISO(t.data_ultima_graduacao)) erro(["tecnico", "data_ultima_graduacao"], "Data inválida.");
      else if (t.data_ultima_graduacao > hoje) erro(["tecnico", "data_ultima_graduacao"], "A data não pode ser futura.");
    }
    const ano = (valor: string, campo: string) => {
      if (!valor) return null;
      const n = Number(valor);
      if (!/^\d{4}$/.test(valor) || n < 1950 || n > anoAtual) {
        erro(["tecnico", campo], `Informe um ano entre 1950 e ${anoAtual}.`);
        return null;
      }
      return n;
    };
    const anoJj = ano(t.ano_inicio_jiu_jitsu, "ano_inicio_jiu_jitsu");
    const anoProf = ano(t.ano_inicio_professor, "ano_inicio_professor");
    if (anoJj && anoProf && anoProf < anoJj) {
      erro(["tecnico", "ano_inicio_professor"], "Não pode ser antes do início no Jiu-Jitsu.");
    }

    if (!v.vinculo.funcao_tecnica) erro(["vinculo", "funcao_tecnica"], "Escolha a função técnica.");
    if (!v.vinculo.tipo_vinculo) erro(["vinculo", "tipo_vinculo"], "Escolha o tipo de vínculo.");
    if (!v.vinculo.publico) erro(["vinculo", "publico"], "Escolha o público atendido.");
    if (v.vinculo.data_entrada && !parseDataISO(v.vinculo.data_entrada)) erro(["vinculo", "data_entrada"], "Data inválida.");

    const p = problemaDisponibilidade(v.disponibilidade);
    if (p) erro(["disponibilidade", p.indice, "fim"], p.mensagem);
  });
}

/** Dados normalizados enviados à função do banco (nada de máscara ou texto cru). */
export function montarPayloadProfessor(v: ProfessorValores) {
  const nulo = (s: string) => (s.trim() ? s.trim() : null);
  return {
    aluno_id: nulo(v.aluno_id),
    nome: v.nome.trim().replace(/\s+/g, " "),
    apelido: nulo(v.apelido),
    data_nascimento: v.data_nascimento,
    sexo: nulo(v.sexo),
    cpf: v.cpf ? somenteDigitos(v.cpf) : null,
    whatsapp: normalizarTelefone(v.whatsapp),
    email: v.email ? v.email.trim().toLowerCase() : null,
    endereco: {
      cep: v.endereco.cep ? somenteDigitos(v.endereco.cep) : null,
      logradouro: nulo(v.endereco.logradouro),
      numero: nulo(v.endereco.numero),
      complemento: nulo(v.endereco.complemento),
      bairro: nulo(v.endereco.bairro),
      cidade: nulo(v.endereco.cidade),
      estado: nulo(v.endereco.estado),
    },
    emergencia: {
      nome: nulo(v.emergencia.nome),
      telefone: v.emergencia.telefone ? normalizarTelefone(v.emergencia.telefone) : null,
      relacao: nulo(v.emergencia.relacao),
    },
    tecnico: {
      faixa_id: nulo(v.tecnico.faixa_id),
      graus: v.tecnico.faixa_id ? v.tecnico.graus : 0,
      data_ultima_graduacao: nulo(v.tecnico.data_ultima_graduacao),
      ano_inicio_jiu_jitsu: nulo(v.tecnico.ano_inicio_jiu_jitsu),
      ano_inicio_professor: nulo(v.tecnico.ano_inicio_professor),
      mestre_graduacao: nulo(v.tecnico.mestre_graduacao),
      equipe_origem: nulo(v.tecnico.equipe_origem),
      federacao: nulo(v.tecnico.federacao),
      registro_federacao: nulo(v.tecnico.registro_federacao),
      certificacoes: nulo(v.tecnico.certificacoes),
      especialidades: nulo(v.tecnico.especialidades),
      historico_esportivo: nulo(v.tecnico.historico_esportivo),
    },
    vinculo: {
      funcao_tecnica: v.vinculo.funcao_tecnica,
      tipo_vinculo: v.vinculo.tipo_vinculo,
      data_entrada: nulo(v.vinculo.data_entrada),
      modalidades: Array.from(new Set(v.vinculo.modalidades)),
      publico: v.vinculo.publico,
      observacoes_internas: nulo(v.vinculo.observacoes_internas),
      situacao: v.vinculo.situacao,
    },
    disponibilidade: [...v.disponibilidade].sort((a, b) => a.dia - b.dia || a.inicio.localeCompare(b.inicio)),
  };
}

export const VALORES_INICIAIS_PROFESSOR: ProfessorEntrada = {
  aluno_id: "",
  nome: "",
  apelido: "",
  data_nascimento: "",
  sexo: "",
  cpf: "",
  whatsapp: "",
  email: "",
  endereco: { cep: "", logradouro: "", numero: "", complemento: "", bairro: "", cidade: "", estado: "" },
  emergencia: { nome: "", telefone: "", relacao: "" },
  tecnico: {
    faixa_id: "",
    graus: 0,
    data_ultima_graduacao: "",
    ano_inicio_jiu_jitsu: "",
    ano_inicio_professor: "",
    mestre_graduacao: "",
    equipe_origem: "",
    federacao: "",
    registro_federacao: "",
    certificacoes: "",
    especialidades: "",
    historico_esportivo: "",
  },
  vinculo: {
    funcao_tecnica: "",
    tipo_vinculo: "",
    data_entrada: "",
    modalidades: [],
    publico: "ambos",
    observacoes_internas: "",
    situacao: "ativo",
  },
  disponibilidade: [],
};

export const SITUACOES = ["pendente", "ativo", "inativo", "suspenso", "rejeitado", "arquivado"] as const;
export type Situacao = (typeof SITUACOES)[number];

export const ROTULO_SITUACAO: Record<Situacao, string> = {
  pendente: "Pendente",
  ativo: "Ativo",
  inativo: "Inativo",
  suspenso: "Suspenso",
  rejeitado: "Rejeitado",
  arquivado: "Arquivado",
};

export const VARIANTE_SITUACAO: Record<Situacao, "sucesso" | "alerta" | "neutro" | "perigo" | "info" | "outline"> = {
  pendente: "alerta",
  ativo: "sucesso",
  inativo: "neutro",
  suspenso: "perigo",
  rejeitado: "perigo",
  arquivado: "outline",
};

export const SEXOS = [
  { valor: "masculino", rotulo: "Masculino" },
  { valor: "feminino", rotulo: "Feminino" },
  { valor: "outro", rotulo: "Outro" },
  { valor: "nao_informado", rotulo: "Prefiro não informar" },
] as const;
export type Sexo = (typeof SEXOS)[number]["valor"];

export const TEMPOS_EXPERIENCIA = [
  { valor: "menos_6_meses", rotulo: "Menos de 6 meses" },
  { valor: "6_a_12_meses", rotulo: "6 a 12 meses" },
  { valor: "1_a_2_anos", rotulo: "1 a 2 anos" },
  { valor: "2_a_5_anos", rotulo: "2 a 5 anos" },
  { valor: "mais_5_anos", rotulo: "Mais de 5 anos" },
] as const;

export const ORIGENS = [
  { valor: "familia_da_graca", rotulo: "Família da Graça" },
  { valor: "indicacao_amigos", rotulo: "Indicação de amigos" },
  { valor: "instagram", rotulo: "Instagram" },
  { valor: "whatsapp", rotulo: "WhatsApp" },
  { valor: "eventos", rotulo: "Eventos" },
  { valor: "outros", rotulo: "Outros" },
] as const;
export type Origem = (typeof ORIGENS)[number]["valor"];

export const CANAIS = [
  { valor: "formulario_publico", rotulo: "Formulário público" },
  { valor: "administrativo", rotulo: "Cadastro pela equipe" },
] as const;

export const PARENTESCOS = ["Mãe", "Pai", "Avó", "Avô", "Tio(a)", "Irmão(ã)", "Tutor(a) legal", "Outro"] as const;

export const ESTADOS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR",
  "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;

export function rotulo<T extends { valor: string; rotulo: string }>(lista: readonly T[], valor: string | null | undefined) {
  return lista.find((i) => i.valor === valor)?.rotulo ?? "—";
}

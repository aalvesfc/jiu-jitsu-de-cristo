export const SITUACOES_PROFESSOR = ["ativo", "inativo", "arquivado"] as const;
export type SituacaoProfessor = (typeof SITUACOES_PROFESSOR)[number];

export const ROTULO_SITUACAO_PROFESSOR: Record<SituacaoProfessor, string> = {
  ativo: "Ativo",
  inativo: "Inativo",
  arquivado: "Arquivado",
};

export const VARIANTE_SITUACAO_PROFESSOR: Record<SituacaoProfessor, "sucesso" | "neutro" | "outline"> = {
  ativo: "sucesso",
  inativo: "neutro",
  arquivado: "outline",
};

export const TIPOS_VINCULO = [
  { valor: "voluntario", rotulo: "Voluntário" },
  { valor: "contratado", rotulo: "Contratado" },
  { valor: "prestador_servico", rotulo: "Prestador de serviço" },
  { valor: "parceiro", rotulo: "Parceiro" },
] as const;
export type TipoVinculo = (typeof TIPOS_VINCULO)[number]["valor"];

export const PUBLICOS = [
  { valor: "adulto", rotulo: "Adulto" },
  { valor: "infantil", rotulo: "Infantil" },
  { valor: "ambos", rotulo: "Ambos" },
] as const;
export type Publico = (typeof PUBLICOS)[number]["valor"];

export const ACESSOS = [
  { valor: "sem_acesso", rotulo: "Sem acesso" },
  { valor: "convite_enviado", rotulo: "Convite enviado" },
  { valor: "ativo", rotulo: "Acesso ativo" },
  { valor: "suspenso", rotulo: "Acesso suspenso" },
] as const;
export type AcessoStatus = (typeof ACESSOS)[number]["valor"];

export const VARIANTE_ACESSO: Record<AcessoStatus, "neutro" | "alerta" | "sucesso" | "perigo"> = {
  sem_acesso: "neutro",
  convite_enviado: "alerta",
  ativo: "sucesso",
  suspenso: "perigo",
};

/** 1 = segunda-feira ... 7 = domingo (mesma convenção do banco). */
export const DIAS_SEMANA = [
  { valor: 1, rotulo: "Segunda-feira", curto: "Seg" },
  { valor: 2, rotulo: "Terça-feira", curto: "Ter" },
  { valor: 3, rotulo: "Quarta-feira", curto: "Qua" },
  { valor: 4, rotulo: "Quinta-feira", curto: "Qui" },
  { valor: 5, rotulo: "Sexta-feira", curto: "Sex" },
  { valor: 6, rotulo: "Sábado", curto: "Sáb" },
  { valor: 7, rotulo: "Domingo", curto: "Dom" },
] as const;

export const TIPOS_DOCUMENTO_PROFESSOR = [
  { valor: "certificado", rotulo: "Certificado" },
  { valor: "comprovante_graduacao", rotulo: "Comprovante de graduação" },
  { valor: "documento_pessoal", rotulo: "Documento pessoal" },
  { valor: "outro", rotulo: "Outro" },
] as const;

export type FuncaoTecnicaRef = { codigo: string; nome: string };
export type ModalidadeRef = { codigo: string; nome: string };

/** "07:00" -> "07h", "18:30" -> "18h30". */
export function formatarHora(h: string): string {
  const [hh, mm] = h.slice(0, 5).split(":");
  return mm === "00" ? `${hh}h` : `${hh}h${mm}`;
}

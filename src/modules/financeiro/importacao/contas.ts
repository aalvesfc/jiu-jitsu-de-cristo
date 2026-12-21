import { z } from "zod";

/**
 * Contas do CJJ (1.2.0): validação do cadastro e formato mostrado na tela.
 *
 * O mesmo esquema serve ao formulário (Thiago Front) e à Server Action
 * `salvarContaCjj`. O banco (`financeiro_conta_salvar`) confere tudo de novo.
 *
 * A tela nunca recebe o número inteiro: a conta do CJJ em nome de pessoa física
 * é dado pessoal (LGPD). Só aparecem os últimos dígitos.
 */

const soDigitos = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v).replace(/\D/g, "") : "");

export const LIMITE_CONTAS_CJJ = 10;

export const esquemaContaCjj = z.object({
  apelido: z
    .unknown()
    .transform((v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : ""))
    .pipe(z.string().max(60, "Apelido: no máximo 60 caracteres.")),
  bancoNome: z
    .unknown()
    .transform((v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : ""))
    .pipe(z.string().min(2, "Informe o nome do banco (ex.: C6 Bank).").max(120, "Banco: no máximo 120 caracteres.")),
  bancoCodigo: z
    .unknown()
    .transform((v) => (typeof v === "string" || typeof v === "number" ? String(v).trim() : ""))
    .pipe(z.string().regex(/^(\d{3})?$/, "O código do banco tem 3 dígitos (ex.: 336). Deixe em branco se não souber."))
    .transform((v) => v || null),
  agencia: z
    .unknown()
    .transform(soDigitos)
    .pipe(z.string().min(1, "Informe a agência (ex.: 0001).").max(6, "Agência: no máximo 6 dígitos.")),
  conta: z
    .unknown()
    .transform(soDigitos)
    .pipe(z.string().min(3, "Informe a conta com o dígito (ex.: 8765432-1).").max(20, "Conta: no máximo 20 dígitos.")),
});

/** O que a tela envia (os campos chegam como texto do formulário). */
export type EntradaContaCjj = { apelido?: string; bancoNome: string; bancoCodigo?: string; agencia: string; conta: string };
export type ContaCjjValidada = z.output<typeof esquemaContaCjj>;

/** Conta do CJJ como a tela recebe: sem o número inteiro. */
export type ContaCjj = {
  id: string;
  apelido: string;
  banco: string;
  bancoCodigo: string | null;
  /** Ex.: "••01" */
  agenciaMascarada: string;
  /** Ex.: "••4321" */
  contaMascarada: string;
};

/** Mantém só os últimos dígitos: 4 da conta, 2 da agência (nunca o número todo). */
export function mascararFinal(digitos: string, visiveis: number): string {
  const d = digitos.replace(/\D/g, "");
  if (!d) return "";
  const mostrar = Math.min(visiveis, Math.max(d.length - 2, 1));
  return `••${d.slice(-mostrar)}`;
}

type LinhaConta = { id: string; apelido: string; banco_nome: string; banco_codigo: string | null; agencia: string; conta: string };

export function contaParaTela(l: LinhaConta): ContaCjj {
  return {
    id: l.id,
    apelido: l.apelido,
    banco: l.banco_nome,
    bancoCodigo: l.banco_codigo,
    agenciaMascarada: mascararFinal(l.agencia, 2),
    contaMascarada: mascararFinal(l.conta, 4),
  };
}

/** Primeira mensagem de erro do Zod, já escrita para o usuário. */
export function primeiroErro(e: z.ZodError): string {
  return e.issues[0]?.message ?? "Confira os dados da conta.";
}

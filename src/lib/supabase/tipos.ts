import type { Database as BancoGerado, Json } from "./database.types";

/**
 * Tipos do banco usados pelos clientes do Supabase.
 *
 * `database.types.ts` é gerado (`npm run db:tipos`) e não deve ser editado. O
 * gerador tipa todo argumento de função como obrigatório e não nulo, porque o
 * Postgres não registra se um parâmetro aceita `null`. Os parâmetros abaixo
 * aceitam `null` por regra de negócio (criar x editar, remover foto, descartar
 * pendência...); a lista fica aqui, num lugar só, conferida contra o SQL.
 *
 * Parâmetros com `DEFAULT NULL` não entram na lista: basta omiti-los.
 */
type Publico = BancoGerado["public"];
type Funcoes = Publico["Functions"];

type ArgsAceitandoNulo<F extends keyof Funcoes, K extends keyof Funcoes[F]["Args"]> = Omit<Funcoes[F], "Args"> & {
  Args: Omit<Funcoes[F]["Args"], K> & { [P in K]: Funcoes[F]["Args"][P] | null };
};

type FuncoesAjustadas = {
  /** p_aluno_id nulo = novo cadastro. */
  cadastro_administrativo_salvar: ArgsAceitandoNulo<"cadastro_administrativo_salvar", "p_aluno_id">;
  /** p_storage_path nulo = remover a foto. */
  aluno_definir_foto: ArgsAceitandoNulo<"aluno_definir_foto", "p_storage_path">;
  /** p_uso_imagem nulo = documento de uso de imagem não apresentado. */
  aluno_registrar_aceites_presenciais: ArgsAceitandoNulo<"aluno_registrar_aceites_presenciais", "p_uso_imagem">;
  /** p_professor_id nulo = novo cadastro. */
  professor_salvar: ArgsAceitandoNulo<"professor_salvar", "p_professor_id">;
  /** p_motivo é opcional. */
  professor_alterar_situacao: ArgsAceitandoNulo<"professor_alterar_situacao", "p_motivo">;
  /** p_storage_path nulo = remover a foto. */
  professor_definir_foto: ArgsAceitandoNulo<"professor_definir_foto", "p_storage_path">;
  /** p_movimentacao_id nulo = nova movimentação. */
  financeiro_salvar: ArgsAceitandoNulo<"financeiro_salvar", "p_movimentacao_id">;
  /** p_de/p_ate nulos = todo o período. */
  financeiro_relatorio: ArgsAceitandoNulo<"financeiro_relatorio", "p_de" | "p_ate">;
  /** p_movimentacao_id nulo = descartar a pendência. */
  financeiro_pendencia_resolver: ArgsAceitandoNulo<"financeiro_pendencia_resolver", "p_movimentacao_id">;
  /** p_banco_codigo nulo = código do banco não informado (o banco deduz pelo nome, se puder). */
  financeiro_conta_salvar: ArgsAceitandoNulo<"financeiro_conta_salvar", "p_banco_codigo">;
  /** p_entidade_id nulo = ação sem registro específico (ex.: exportação). */
  registrar_auditoria: ArgsAceitandoNulo<"registrar_auditoria", "p_entidade_id">;
};

export type Database = Omit<BancoGerado, "public"> & {
  public: Omit<Publico, "Functions"> & {
    Functions: Omit<Funcoes, keyof FuncoesAjustadas> & FuncoesAjustadas;
  };
};

export type { Json };
export type SituacaoAluno = Publico["Enums"]["situacao_aluno"];
export type SituacaoProfessor = Publico["Enums"]["situacao_professor"];

/**
 * Converte um valor para `Json` com as mesmas regras do JSON.stringify
 * (propriedades `undefined` somem, datas viram texto ISO, números não finitos
 * viram null). É o que o PostgREST receberia de qualquer forma.
 */
export function paraJson(valor: unknown): Json {
  if (valor === null || typeof valor === "string" || typeof valor === "boolean") return valor;
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : null;
  if (valor instanceof Date) return valor.toISOString();
  if (Array.isArray(valor)) return valor.map((item) => (item === undefined || typeof item === "function" ? null : paraJson(item)));
  if (typeof valor === "object") {
    const saida: { [chave: string]: Json | undefined } = {};
    for (const [chave, item] of Object.entries(valor)) {
      if (item !== undefined && typeof item !== "function" && typeof item !== "symbol") saida[chave] = paraJson(item);
    }
    return saida;
  }
  return null;
}

/**
 * Estreita um texto do banco para uma das opções conhecidas. Colunas com
 * `check` (ex.: duplicidade_status) chegam tipadas como `string`; um valor fora
 * da lista vira o padrão em vez de passar adiante sem conferência.
 */
export function umDe<T extends string>(valor: string | null | undefined, opcoes: readonly T[], padrao: T): T {
  return (opcoes as readonly string[]).includes(valor ?? "") ? (valor as T) : padrao;
}

/** Diz se o valor é uma das opções (útil para validar entrada antes de chamar o banco). */
export function ehUmDe<T extends string>(valor: string, opcoes: readonly T[]): valor is T {
  return (opcoes as readonly string[]).includes(valor);
}

/** Lê um campo `jsonb` como objeto; qualquer outro formato vira objeto vazio. */
export function objetoJson(valor: Json | null | undefined): { [chave: string]: Json | undefined } {
  return valor !== null && typeof valor === "object" && !Array.isArray(valor) ? valor : {};
}


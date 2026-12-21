import { z } from "zod";

/**
 * Formato da leitura de um documento financeiro. A resposta da IA nunca é
 * confiada: passa por esta validação, que descarta o que não estiver no formato
 * esperado (valor inválido vira null — e o banco manda para pendência).
 */

export type ItemLeitura = {
  valor: string | null;
  natureza: "credito" | "debito" | "desconhecida";
  data: string | null;
  hora: string | null;
  pagador: string | null;
  recebedor: string | null;
  banco_origem: string | null;
  banco_destino: string | null;
  /** Código COMPE (3 dígitos) e agência/conta só com dígitos e "*" de máscara; null se ilegível. */
  banco_codigo_origem: string | null;
  agencia_origem: string | null;
  conta_origem: string | null;
  banco_codigo_destino: string | null;
  agencia_destino: string | null;
  conta_destino: string | null;
  forma: "pix" | "transferencia" | "cartao" | "dinheiro" | "outros" | null;
  situacao: "concluida" | "agendada" | "pendente" | "cancelada" | "recusada" | "desconhecida";
  saldo: boolean;
  identificador: string | null;
  e2e_id: string | null;
  autenticacao: string | null;
  descricao: string | null;
};

/** Conta do próprio extrato (cabeçalho). O banco usa para saber se o extrato é do CJJ. */
export type ContaLeitura = {
  banco: string | null;
  banco_codigo: string | null;
  agencia: string | null;
  conta: string | null;
};

export type Leitura = {
  tipo_documento: "comprovante" | "extrato" | "outro";
  legivel: boolean;
  titular_extrato: string | null;
  conta_extrato: ContaLeitura | null;
  movimentacoes: ItemLeitura[];
};

const MAX_ITENS = 500;

function texto(max: number) {
  return z
    .unknown()
    .transform((v) => {
      if (typeof v !== "string" && typeof v !== "number") return null;
      // Remove caracteres de controle e espaços repetidos.
      const t = String(v).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
      return t ? t.slice(0, max) : null;
    });
}

function opcao<T extends string>(valores: readonly T[], padrao: T | null) {
  return z.unknown().transform((v) => {
    const t = typeof v === "string" ? v.trim().toLowerCase() : "";
    return (valores as readonly string[]).includes(t) ? (t as T) : padrao;
  });
}

/** Valor sempre positivo, com ponto decimal e até 2 casas ("1234.56"). */
export function normalizarValor(v: unknown): string | null {
  if (typeof v === "number") {
    if (!Number.isFinite(v) || v <= 0) return null;
    v = v.toFixed(2);
  }
  if (typeof v !== "string") return null;
  let t = v.replace(/R\$|\s/gi, "").replace(/^[-+]/, "");
  // Ponto de milhar só quando não há ambiguidade ("1.234,56" ou "1.234.567"); "12.345" é recusado.
  if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(t) || /^\d{1,3}(\.\d{3}){2,}$/.test(t) || /^\d+,\d{1,2}$/.test(t)) {
    t = t.replace(/\./g, "").replace(",", ".");
  }
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(t)) return null;
  const [i, d = ""] = t.split(".");
  const inteiro = String(Number(i));
  const n = `${inteiro}.${d.padEnd(2, "0")}`;
  return Number(n) > 0 ? n : null;
}

function normalizarData(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (!m) {
    const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t);
    if (br) m = [t, br[3], br[2], br[1]] as unknown as RegExpExecArray;
  }
  if (!m) return null;
  const [a, me, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(a, me - 1, d));
  if (dt.getUTCFullYear() !== a || dt.getUTCMonth() !== me - 1 || dt.getUTCDate() !== d || a < 2000) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

function normalizarHora(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(v.trim());
  if (!m) return null;
  const [h, mi, s] = [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)];
  if (h > 23 || mi > 59 || s > 59) return null;
  return `${String(h).padStart(2, "0")}:${m[2]}:${String(s).padStart(2, "0")}`;
}

/** Caracteres que os bancos usam para esconder dígitos; todos viram "*". */
const MASCARA = /[*xX\u2022\u25CF\u00B7\u2219]/g;
const MAX_CONTA = 20;

/**
 * Agência ou conta lida pela IA: fica só com dígitos e "*" (máscara).
 * - Separadores (espaço, ponto, hífen, barra) saem: "8765432-1" vira "87654321".
 * - Dígito verificador "X" depois do hífen ("87654321-X") é descartado: o banco
 *   já compara com e sem o último dígito.
 * - Agência com dígito ("1234-5") fica só com a agência ("1234").
 * - Qualquer outra letra, texto maior que 20 caracteres ou número todo
 *   mascarado vira null: na dúvida, nada de conta (o banco usa o nome como
 *   reserva ou abre pendência).
 */
function normalizarNumeroConta(v: unknown, agencia: boolean): string | null {
  if (typeof v === "number") v = Number.isSafeInteger(v) && v >= 0 ? String(v) : null;
  if (typeof v !== "string") return null;
  // Rótulos que a IA às vezes copia junto ("Ag. 0001", "C/C 123").
  let t = v.trim().replace(/^(ag[eê]ncia|ag|conta corrente|conta|c\/c|cc)\.?:?\s*/i, "");
  t = t.replace(/\s*-\s*[xX]$/, "");
  if (agencia) {
    const dv = /^(\d{1,4})\s*-\s*\d$/.exec(t);
    if (dv) t = dv[1];
  }
  t = t.replace(/[\s.\-/]/g, "").replace(MASCARA, "*");
  if (!t || t.length > MAX_CONTA || !/^[\d*]+$/.test(t) || !/\d/.test(t)) return null;
  return t;
}

export const normalizarAgencia = (v: unknown) => normalizarNumeroConta(v, true);
export const normalizarConta = (v: unknown) => normalizarNumeroConta(v, false);

/** Código COMPE do banco: exatamente 3 dígitos ("336"); o número 33 vira "033". */
export function normalizarBancoCodigo(v: unknown): string | null {
  if (typeof v === "number") v = Number.isInteger(v) && v >= 0 && v < 1000 ? String(v).padStart(3, "0") : null;
  if (typeof v !== "string") return null;
  const t = v.trim();
  return /^\d{3}$/.test(t) ? t : null;
}

const esquemaItem = z.object({
  valor: z.unknown().transform(normalizarValor),
  natureza: opcao(["credito", "debito", "desconhecida"] as const, "desconhecida"),
  data: z.unknown().transform(normalizarData),
  hora: z.unknown().transform(normalizarHora),
  pagador: texto(150),
  recebedor: texto(150),
  banco_origem: texto(120),
  banco_destino: texto(120),
  banco_codigo_origem: z.unknown().transform(normalizarBancoCodigo),
  agencia_origem: z.unknown().transform(normalizarAgencia),
  conta_origem: z.unknown().transform(normalizarConta),
  banco_codigo_destino: z.unknown().transform(normalizarBancoCodigo),
  agencia_destino: z.unknown().transform(normalizarAgencia),
  conta_destino: z.unknown().transform(normalizarConta),
  forma: opcao(["pix", "transferencia", "cartao", "dinheiro", "outros"] as const, null),
  situacao: opcao(["concluida", "agendada", "pendente", "cancelada", "recusada", "desconhecida"] as const, "desconhecida"),
  saldo: z.unknown().transform((v) => v === true),
  identificador: texto(100),
  e2e_id: z.unknown().transform((v) => {
    const t = typeof v === "string" ? v.replace(/\s/g, "").toUpperCase() : "";
    // EndToEndId do Pix: E + 8 dígitos do ISPB + data/hora + sequencial (32 caracteres).
    return /^E[0-9A-Z]{31}$/.test(t) ? t : null;
  }),
  autenticacao: texto(120),
  descricao: texto(200),
});

const esquemaConta = z.object({
  banco: texto(120),
  banco_codigo: z.unknown().transform(normalizarBancoCodigo),
  agencia: z.unknown().transform(normalizarAgencia),
  conta: z.unknown().transform(normalizarConta),
});

/** Conta do extrato: objeto com os 4 campos; sem nenhum campo legível vira null. */
function normalizarContaExtrato(v: unknown): ContaLeitura | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const r = esquemaConta.safeParse(completar(v, Object.keys(esquemaConta.shape)));
  if (!r.success) return null;
  const c = r.data;
  return c.banco || c.banco_codigo || c.agencia || c.conta ? c : null;
}

const esquemaLeitura = z.object({
  tipo_documento: opcao(["comprovante", "extrato", "outro"] as const, "outro"),
  legivel: z.unknown().transform((v) => v === true),
  titular_extrato: texto(150),
  conta_extrato: z.unknown().transform(normalizarContaExtrato),
  movimentacoes: z
    .unknown()
    .transform((v) => (Array.isArray(v) ? v.slice(0, MAX_ITENS) : []))
    .pipe(z.array(z.unknown())),
});

/** Garante todas as chaves (ausente = null) antes de validar. */
function completar(v: unknown, chaves: string[]): Record<string, unknown> {
  const o = v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  return Object.fromEntries(chaves.map((k) => [k, o[k] ?? null]));
}

const ilegivel = (): Leitura => ({ tipo_documento: "outro", legivel: false, titular_extrato: null, conta_extrato: null, movimentacoes: [] });

/** Valida e limpa a resposta da IA. Nunca lança: o que não presta vira "ilegível". */
export function sanitizarLeitura(entrada: unknown): Leitura {
  // Alguns modelos (ex.: gemini-3-flash-preview) devolvem o objeto pedido dentro
  // de uma lista: [{...}]. Só uma lista de um único objeto é aceita assim.
  const bruta = Array.isArray(entrada) && entrada.length === 1 ? entrada[0] : entrada;
  if (!bruta || typeof bruta !== "object" || Array.isArray(bruta)) return ilegivel();
  const base = esquemaLeitura.safeParse(completar(bruta, Object.keys(esquemaLeitura.shape)));
  if (!base.success) return ilegivel();
  const movimentacoes: ItemLeitura[] = [];
  for (const item of base.data.movimentacoes) {
    const r = esquemaItem.safeParse(completar(item, Object.keys(esquemaItem.shape)));
    if (r.success) movimentacoes.push(r.data as ItemLeitura);
  }
  return {
    tipo_documento: base.data.tipo_documento ?? "outro",
    legivel: base.data.legivel,
    titular_extrato: base.data.titular_extrato,
    conta_extrato: base.data.conta_extrato,
    movimentacoes,
  };
}

/** Texto de conclusão conforme o resultado do lote. */
export function mensagemConclusao(
  documentos: {
    status: "processado" | "duplicado" | "erro";
    tipo_documento: string | null;
    pendencias: number;
    cadastradas?: number;
    transferencias_internas?: number;
  }[],
): { titulo: string; completa: boolean } {
  const parcial = documentos.some((d) => d.status === "erro" || d.pendencias > 0);
  if (parcial || documentos.length === 0) return { titulo: "Importação parcialmente concluída", completa: false };
  // Arquivo já importado ou só movimentações repetidas: não dizer que cadastrou.
  const novas = documentos.reduce((s, d) => s + (d.status === "processado" ? (d.cadastradas ?? 1) : 0), 0);
  if (novas === 0) {
    // Transferência entre contas do CJJ não é "nada": é reconhecida, só não muda o saldo.
    const internas = documentos.reduce((s, d) => s + (d.status === "processado" ? (d.transferencias_internas ?? 0) : 0), 0);
    if (internas > 0) return { titulo: "Transferência entre contas do CJJ reconhecida (o saldo não muda)", completa: true };
    return { titulo: "Nenhuma movimentação nova para cadastrar", completa: true };
  }
  if (documentos.length > 1) return { titulo: "Documentos cadastrados com sucesso!", completa: true };
  return {
    titulo: documentos[0].tipo_documento === "extrato" ? "Extrato cadastrado com sucesso!" : "Comprovante cadastrado com sucesso!",
    completa: true,
  };
}

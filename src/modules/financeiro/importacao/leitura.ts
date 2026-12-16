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
  forma: "pix" | "transferencia" | "cartao" | "dinheiro" | "outros" | null;
  situacao: "concluida" | "agendada" | "pendente" | "cancelada" | "recusada" | "desconhecida";
  saldo: boolean;
  identificador: string | null;
  e2e_id: string | null;
  autenticacao: string | null;
  descricao: string | null;
};

export type Leitura = {
  tipo_documento: "comprovante" | "extrato" | "outro";
  legivel: boolean;
  titular_extrato: string | null;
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

const esquemaItem = z.object({
  valor: z.unknown().transform(normalizarValor),
  natureza: opcao(["credito", "debito", "desconhecida"] as const, "desconhecida"),
  data: z.unknown().transform(normalizarData),
  hora: z.unknown().transform(normalizarHora),
  pagador: texto(150),
  recebedor: texto(150),
  banco_origem: texto(120),
  banco_destino: texto(120),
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

const esquemaLeitura = z.object({
  tipo_documento: opcao(["comprovante", "extrato", "outro"] as const, "outro"),
  legivel: z.unknown().transform((v) => v === true),
  titular_extrato: texto(150),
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

/** Valida e limpa a resposta da IA. Nunca lança: o que não presta vira "ilegível". */
export function sanitizarLeitura(entrada: unknown): Leitura {
  // Alguns modelos (ex.: gemini-3-flash-preview) devolvem o objeto pedido dentro
  // de uma lista: [{...}]. Só uma lista de um único objeto é aceita assim.
  const bruta = Array.isArray(entrada) && entrada.length === 1 ? entrada[0] : entrada;
  if (!bruta || typeof bruta !== "object" || Array.isArray(bruta)) {
    return { tipo_documento: "outro", legivel: false, titular_extrato: null, movimentacoes: [] };
  }
  const base = esquemaLeitura.safeParse(completar(bruta, Object.keys(esquemaLeitura.shape)));
  if (!base.success) return { tipo_documento: "outro", legivel: false, titular_extrato: null, movimentacoes: [] };
  const movimentacoes: ItemLeitura[] = [];
  for (const item of base.data.movimentacoes) {
    const r = esquemaItem.safeParse(completar(item, Object.keys(esquemaItem.shape)));
    if (r.success) movimentacoes.push(r.data as ItemLeitura);
  }
  return {
    tipo_documento: base.data.tipo_documento ?? "outro",
    legivel: base.data.legivel,
    titular_extrato: base.data.titular_extrato,
    movimentacoes,
  };
}

/** Texto de conclusão conforme o resultado do lote. */
export function mensagemConclusao(
  documentos: { status: "processado" | "duplicado" | "erro"; tipo_documento: string | null; pendencias: number; cadastradas?: number }[],
): { titulo: string; completa: boolean } {
  const parcial = documentos.some((d) => d.status === "erro" || d.pendencias > 0);
  if (parcial || documentos.length === 0) return { titulo: "Importação parcialmente concluída", completa: false };
  // Arquivo já importado ou só movimentações repetidas: não dizer que cadastrou.
  const novas = documentos.reduce((s, d) => s + (d.status === "processado" ? (d.cadastradas ?? 1) : 0), 0);
  if (novas === 0) return { titulo: "Nenhuma movimentação nova para cadastrar", completa: true };
  if (documentos.length > 1) return { titulo: "Documentos cadastrados com sucesso!", completa: true };
  return {
    titulo: documentos[0].tipo_documento === "extrato" ? "Extrato cadastrado com sucesso!" : "Comprovante cadastrado com sucesso!",
    completa: true,
  };
}

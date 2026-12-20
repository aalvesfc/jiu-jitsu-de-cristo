import { centavosDoBanco } from "@/modules/financeiro/dinheiro";

/** Valores em centavos inteiros (nunca float de reais). */
export type MesFinanceiro = { mes: string; entradas: number; saidas: number; saldo: number };

export type MovimentacaoMes = { tipo: "entrada" | "saida"; valor: string | number; data_movimentacao: string };

/** Os 12 meses que terminam no mês de `hoje` (AAAA-MM-DD), do mais antigo ao atual. */
export function ultimosMeses(hoje: string, quantidade = 12): string[] {
  const ano = Number(hoje.slice(0, 4));
  const mes = Number(hoje.slice(5, 7)) - 1;
  return Array.from({ length: quantidade }, (_, i) => {
    const d = new Date(Date.UTC(ano, mes - (quantidade - 1 - i), 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

/**
 * Soma entradas e saídas confirmadas por mês e acumula o saldo a partir do
 * saldo anterior à janela. Tudo em centavos inteiros: o saldo continua sendo
 * calculado (entradas − saídas), nunca guardado.
 */
export function montarMesesFinanceiro(movimentacoes: MovimentacaoMes[], saldoAnterior: number, meses: string[]): MesFinanceiro[] {
  const porMes = new Map(meses.map((m) => [m, { entradas: 0, saidas: 0 }]));
  for (const mv of movimentacoes) {
    const alvo = porMes.get(mv.data_movimentacao.slice(0, 7));
    if (!alvo) continue;
    const centavos = centavosDoBanco(mv.valor);
    if (mv.tipo === "entrada") alvo.entradas += centavos;
    else alvo.saidas += centavos;
  }
  let saldo = saldoAnterior;
  return meses.map((mes) => {
    const { entradas, saidas } = porMes.get(mes) ?? { entradas: 0, saidas: 0 };
    saldo += entradas - saidas;
    return { mes, entradas, saidas, saldo };
  });
}

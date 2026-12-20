import { describe, expect, it } from "vitest";
import { montarMesesFinanceiro, ultimosMeses } from "@/modules/dashboard/financeiro-mensal";

describe("gráfico financeiro do Dashboard", () => {
  it("lista os 12 meses até o atual, atravessando a virada do ano", () => {
    const meses = ultimosMeses("2026-03-15");
    expect(meses).toHaveLength(12);
    expect(meses[0]).toBe("2025-04");
    expect(meses[11]).toBe("2026-03");
  });

  it("soma por mês em centavos e acumula o saldo a partir do saldo anterior", () => {
    const meses = ["2026-10", "2026-11", "2026-12"];
    const r = montarMesesFinanceiro(
      [
        { tipo: "entrada", valor: "0.10", data_movimentacao: "2026-10-01" },
        { tipo: "entrada", valor: "0.20", data_movimentacao: "2026-10-20" },
        { tipo: "saida", valor: "120.50", data_movimentacao: "2026-12-02" },
        { tipo: "entrada", valor: "500.00", data_movimentacao: "2026-12-01" },
        { tipo: "entrada", valor: "99.00", data_movimentacao: "2026-09-30" }, // fora da janela
      ],
      80000,
      meses,
    );
    expect(r).toEqual([
      { mes: "2026-10", entradas: 30, saidas: 0, saldo: 80030 },
      { mes: "2026-11", entradas: 0, saidas: 0, saldo: 80030 },
      { mes: "2026-12", entradas: 50000, saidas: 12050, saldo: 117980 },
    ]);
  });
});

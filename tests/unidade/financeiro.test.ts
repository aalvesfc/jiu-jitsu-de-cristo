import { describe, expect, it } from "vitest";
import { centavosDoBanco, centavosParaTexto, formatarReais, mascararReais, paraCentavos } from "@/modules/financeiro/dinheiro";
import { criarSchemaMovimentacao, montarPayloadMovimentacao } from "@/modules/financeiro/schema";

describe("dinheiro em centavos", () => {
  it("converte o texto digitado sem ponto flutuante", () => {
    expect(paraCentavos("800,00")).toBe(80000);
    expect(paraCentavos("1.234,56")).toBe(123456);
    expect(paraCentavos("R$ 0,10")).toBe(10);
    expect(paraCentavos("0,5")).toBe(50);
    expect(paraCentavos("15")).toBe(1500);
    expect(paraCentavos("")).toBeNull();
    expect(paraCentavos("1,234")).toBeNull();
    expect(paraCentavos("12.34")).toBeNull();
    expect(paraCentavos("abc")).toBeNull();
    expect(paraCentavos("-5,00")).toBeNull();
  });

  it("soma 0,10 + 0,20 exatamente (sem 0,30000000000000004)", () => {
    const total = ["0,10", "0,20"].reduce((s, v) => s + paraCentavos(v)!, 0);
    expect(total).toBe(30);
    expect(formatarReais(total)).toBe("R$ 0,30");
  });

  it("formata em reais com sinal", () => {
    expect(formatarReais(80000)).toBe("R$ 800,00");
    expect(formatarReais(123456789)).toBe("R$ 1.234.567,89");
    expect(formatarReais(0)).toBe("R$ 0,00");
    expect(formatarReais(-5050)).toBe("− R$ 50,50");
    expect(formatarReais(1500, "+")).toBe("+ R$ 15,00");
    expect(formatarReais(1500, "-")).toBe("- R$ 15,00");
  });

  it("lê o valor do banco (texto ou número) e devolve o formato da função", () => {
    expect(centavosDoBanco("800.00")).toBe(80000);
    expect(centavosDoBanco("-50.00")).toBe(-5000);
    expect(centavosDoBanco(85.5)).toBe(8550);
    expect(centavosDoBanco("0.01")).toBe(1);
    expect(centavosDoBanco(null)).toBe(0);
    expect(centavosParaTexto(80000)).toBe("800.00");
    expect(centavosParaTexto(5)).toBe("0.05");
  });

  it("máscara do campo: dígitos entram pela direita", () => {
    expect(mascararReais("1")).toBe("0,01");
    expect(mascararReais("80000")).toBe("800,00");
    expect(mascararReais("R$ 1.234,56")).toBe("1.234,56");
    expect(mascararReais("")).toBe("");
    expect(mascararReais("000")).toBe("");
  });
});

describe("formulário de movimentação", () => {
  const base = { nome_pessoa: "Ana Souza", valor: "100,00", data: "01/12/2026", descricao: "Contribuição para compra do tatame", forma_pagamento: "pix", observacoes: "" };

  it("entrada exige contribuinte; saída não", () => {
    expect(criarSchemaMovimentacao("entrada", "2026-12-15").safeParse({ ...base, nome_pessoa: "" }).success).toBe(false);
    expect(criarSchemaMovimentacao("saida", "2026-12-15").safeParse({ ...base, nome_pessoa: "" }).success).toBe(true);
  });

  it("recusa valor zero, data futura ou inválida e forma incompatível", () => {
    const s = criarSchemaMovimentacao("entrada", "2026-12-15");
    expect(s.safeParse({ ...base, valor: "0,00" }).success).toBe(false);
    expect(s.safeParse({ ...base, data: "16/12/2026" }).success).toBe(false);
    expect(s.safeParse({ ...base, data: "31/02/2026" }).success).toBe(false);
    expect(s.safeParse({ ...base, forma_pagamento: "cartao" }).success).toBe(false);
    expect(criarSchemaMovimentacao("saida", "2026-12-15").safeParse({ ...base, forma_pagamento: "cartao" }).success).toBe(true);
    // Data retroativa é permitida.
    expect(s.safeParse({ ...base, data: "10/03/2025" }).success).toBe(true);
  });

  it("monta o payload com valor em texto exato e data ISO", () => {
    const p = montarPayloadMovimentacao("entrada", { ...base, valor: "1.234,56", observacoes: "  " }, "chave");
    expect(p).toMatchObject({ tipo: "entrada", valor: "1234.56", data_movimentacao: "2026-12-01", observacoes: null, chave_envio: "chave" });
  });
});

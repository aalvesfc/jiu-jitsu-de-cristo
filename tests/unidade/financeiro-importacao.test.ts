import { describe, expect, it } from "vitest";
import { mensagemConclusao, normalizarValor, sanitizarLeitura } from "@/modules/financeiro/importacao/leitura";

describe("validação da leitura da IA", () => {
  it("normaliza valores sem inventar", () => {
    expect(normalizarValor("1234.56")).toBe("1234.56");
    expect(normalizarValor("R$ 1.234,56")).toBe("1234.56");
    expect(normalizarValor("50,5")).toBe("50.50");
    expect(normalizarValor("-80.00")).toBe("80.00");
    expect(normalizarValor(800)).toBe("800.00");
    expect(normalizarValor("0.00")).toBeNull();
    expect(normalizarValor("abc")).toBeNull();
    expect(normalizarValor("12.345")).toBeNull();
    expect(normalizarValor(null)).toBeNull();
  });

  it("descarta o que não está no formato e preenche com null", () => {
    const l = sanitizarLeitura({
      tipo_documento: "COMPROVANTE",
      legivel: true,
      movimentacoes: [
        {
          valor: "R$ 100,00",
          data: "01/12/2026",
          hora: "9:05",
          pagador: "  Maria\n da  Silva ",
          recebedor: 123,
          forma: "PIX",
          situacao: "concluida",
          e2e_id: "e1234567820261201090512345678901",
          natureza: "qualquer",
          saldo: "true",
        },
        "lixo",
      ],
    });
    expect(l.tipo_documento).toBe("comprovante");
    expect(l.movimentacoes).toHaveLength(2);
    const m = l.movimentacoes[0];
    expect(m).toMatchObject({
      valor: "100.00",
      data: "2026-12-01",
      hora: "09:05:00",
      pagador: "Maria da Silva",
      recebedor: "123",
      forma: "pix",
      situacao: "concluida",
      natureza: "desconhecida",
      saldo: false,
      e2e_id: "E1234567820261201090512345678901",
    });
    // Item que não é objeto vira um item vazio (sem valor → o banco manda para pendência).
    expect(l.movimentacoes[1]).toMatchObject({ valor: null, data: null, situacao: "desconhecida" });
  });

  it("datas inválidas e EndToEndId mal formado viram null", () => {
    const l = sanitizarLeitura({ tipo_documento: "extrato", legivel: true, movimentacoes: [{ data: "31/02/2026", e2e_id: "123", hora: "25:00" }] });
    expect(l.movimentacoes[0]).toMatchObject({ data: null, e2e_id: null, hora: null });
  });

  it("resposta fora do formato é tratada como ilegível", () => {
    expect(sanitizarLeitura("texto qualquer")).toMatchObject({ legivel: false, tipo_documento: "outro", movimentacoes: [] });
    expect(sanitizarLeitura(null).legivel).toBe(false);
    expect(sanitizarLeitura({ tipo_documento: "fatura", legivel: "sim" })).toMatchObject({ tipo_documento: "outro", legivel: false });
  });

  it("aceita o objeto dentro de uma lista de um item (formato do gemini-3-flash-preview)", () => {
    const leitura = { tipo_documento: "comprovante", legivel: true, titular_extrato: null, movimentacoes: [{ valor: "100.00", data: "2026-12-10", situacao: "concluida" }] };
    expect(sanitizarLeitura([leitura])).toMatchObject({ tipo_documento: "comprovante", legivel: true, movimentacoes: [{ valor: "100.00", data: "2026-12-10" }] });
    // Mais de um objeto na lista é ambíguo: continua ilegível.
    expect(sanitizarLeitura([leitura, leitura])).toMatchObject({ legivel: false, movimentacoes: [] });
    expect(sanitizarLeitura([])).toMatchObject({ legivel: false });
  });

  it("limita a quantidade de itens", () => {
    const l = sanitizarLeitura({ tipo_documento: "extrato", legivel: true, movimentacoes: Array.from({ length: 900 }, () => ({})) });
    expect(l.movimentacoes).toHaveLength(500);
  });
});

describe("mensagem de conclusão", () => {
  const ok = (tipo: string) => ({ status: "processado" as const, tipo_documento: tipo, pendencias: 0 });
  it("usa o texto certo para extrato, comprovante e vários documentos", () => {
    expect(mensagemConclusao([ok("extrato")])).toEqual({ titulo: "Extrato cadastrado com sucesso!", completa: true });
    expect(mensagemConclusao([ok("comprovante")])).toEqual({ titulo: "Comprovante cadastrado com sucesso!", completa: true });
    expect(mensagemConclusao([ok("comprovante"), ok("extrato")])).toEqual({ titulo: "Documentos cadastrados com sucesso!", completa: true });
  });
  it("não mostra sucesso integral com erro ou pendência", () => {
    expect(mensagemConclusao([ok("comprovante"), { status: "erro", tipo_documento: null, pendencias: 0 }]).completa).toBe(false);
    expect(mensagemConclusao([{ ...ok("extrato"), pendencias: 2 }])).toEqual({ titulo: "Importação parcialmente concluída", completa: false });
  });
  it("não diz que cadastrou quando nada novo entrou", () => {
    const duplicado = { status: "duplicado" as const, tipo_documento: null, pendencias: 0, cadastradas: 0 };
    const nada = { titulo: "Nenhuma movimentação nova para cadastrar", completa: true };
    expect(mensagemConclusao([duplicado])).toEqual(nada);
    expect(mensagemConclusao([{ ...ok("comprovante"), cadastradas: 0 }])).toEqual(nada);
    expect(mensagemConclusao([duplicado, { ...ok("comprovante"), cadastradas: 1 }]).titulo).toBe("Documentos cadastrados com sucesso!");
  });
});

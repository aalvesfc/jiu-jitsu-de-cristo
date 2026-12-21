import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lerDocumentoFinanceiro, prepararParaLeitura } from "@/modules/financeiro/importacao/leitor-ia";

describe("preparo da imagem para a IA", () => {
  it("reduz foto grande para no máximo 2048 px em JPEG", async () => {
    const grande = await sharp({ create: { width: 4000, height: 3000, channels: 3, background: "#ffffff" } }).png().toBuffer();
    const r = await prepararParaLeitura(grande, "image/png");
    expect(r.mime).toBe("image/jpeg");
    const meta = await sharp(r.bytes).metadata();
    expect(Math.max(meta.width ?? 0, meta.height ?? 0)).toBe(2048);
  });

  it("não mexe em imagem pequena nem em PDF", async () => {
    const pequena = await sharp({ create: { width: 800, height: 600, channels: 3, background: "#ffffff" } }).png().toBuffer();
    expect(await prepararParaLeitura(pequena, "image/png")).toEqual({ bytes: pequena, mime: "image/png" });
    const pdf = Buffer.from("%PDF-1.4 teste");
    expect(await prepararParaLeitura(pdf, "application/pdf")).toEqual({ bytes: pdf, mime: "application/pdf" });
  });
});

describe("tentativas no Gemini", () => {
  const leituraValida = {
    tipo_documento: "comprovante",
    legivel: true,
    titular_extrato: null,
    movimentacoes: [{ valor: "150.00", natureza: "desconhecida", data: "2026-12-01", situacao: "concluida", saldo: false }],
  };
  const respostaOk = () =>
    new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "pensando", thought: true }, { text: JSON.stringify(leituraValida) }] } }] }), {
      status: 200,
    });

  beforeEach(() => {
    vi.stubEnv("GEMINI_API_KEY", "chave-de-teste");
    vi.stubEnv("GEMINI_MODELO", "modelo-principal");
    vi.stubEnv("GEMINI_MODELO_RESERVA", "modelo-reserva");
    vi.stubEnv("FINANCEIRO_IA_SIMULADA", "false");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("modelo sobrecarregado: a nova tentativa vai ao modelo reserva, com raciocínio reduzido", async () => {
    const chamadas: { url: string; corpo: { generationConfig: { thinkingConfig: unknown } } }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        chamadas.push({ url, corpo: JSON.parse(String(init.body)) });
        return chamadas.length === 1 ? new Response("{}", { status: 503 }) : respostaOk();
      }),
    );
    const r = await lerDocumentoFinanceiro(Buffer.from("%PDF-1.4"), "application/pdf");
    expect(chamadas).toHaveLength(2);
    expect(chamadas[0].url).toContain("modelo-principal");
    expect(chamadas[1].url).toContain("modelo-reserva");
    expect(chamadas[0].corpo.generationConfig.thinkingConfig).toEqual({ thinkingLevel: "low" });
    expect(r.movimentacoes[0]?.valor).toBe("150.00");
  });

  it("erro de requisição (4xx) não repete", async () => {
    const espiao = vi.fn(async () => new Response("{}", { status: 400 }));
    vi.stubGlobal("fetch", espiao);
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(lerDocumentoFinanceiro(Buffer.from("%PDF-1.4"), "application/pdf")).rejects.toThrow("Não foi possível ler");
    expect(espiao).toHaveBeenCalledTimes(1);
  });

  it("sobrecarga persistente: 4 tentativas alternando os modelos, com pausas, e depois desiste", async () => {
    vi.useFakeTimers();
    try {
      const urls: string[] = [];
      vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string) => {
          urls.push(url);
          return new Response("{}", { status: 503 });
        }),
      );
      const leitura = lerDocumentoFinanceiro(Buffer.from("%PDF-1.4"), "application/pdf");
      const verificacao = expect(leitura).rejects.toThrow("sobrecarregado");
      await vi.runAllTimersAsync();
      await verificacao;
      expect(urls).toHaveLength(4);
      expect(urls.map((u) => (u.includes("modelo-reserva") ? "r" : "p")).join("")).toBe("prpr");
    } finally {
      vi.useRealTimers();
    }
  });

  it("sobrecarga passageira: a terceira tentativa lê o documento", async () => {
    vi.useFakeTimers();
    try {
      let n = 0;
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => (++n < 3 ? new Response("{}", { status: 503 }) : respostaOk())),
      );
      const leitura = lerDocumentoFinanceiro(Buffer.from("%PDF-1.4"), "application/pdf");
      await vi.runAllTimersAsync();
      expect((await leitura).movimentacoes[0]?.valor).toBe("150.00");
      expect(n).toBe(3);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("leitura de agência e conta (contas do CJJ, 1.2.0)", () => {
  // Caso real de 10/12/2026: Pix de R$ 100 da conta XP do titular para a conta C6 do CJJ.
  const casoReal = {
    tipo_documento: "comprovante",
    legivel: true,
    titular_extrato: null,
    conta_extrato: null,
    movimentacoes: [
      {
        valor: "100.00",
        natureza: "desconhecida",
        data: "2026-12-10",
        hora: "15:58:00",
        pagador: "Jose Carlos da Silva",
        recebedor: "Jose Carlos da Silva",
        banco_origem: "XP Investimentos",
        banco_destino: "Banco C6 S.A.",
        banco_codigo_origem: null,
        agencia_origem: "0001",
        conta_origem: "1234567",
        banco_codigo_destino: null,
        agencia_destino: "0001",
        conta_destino: "87654321",
        forma: "pix",
        situacao: "concluida",
        saldo: false,
      },
    ],
  };

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("as instruções enviadas ao Gemini pedem agência e conta dos dois lados e a conta do extrato", async () => {
    vi.stubEnv("GEMINI_API_KEY", "chave-de-teste");
    vi.stubEnv("FINANCEIRO_IA_SIMULADA", "false");
    let instrucoes = "";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        const corpo = JSON.parse(String(init.body)) as { contents: { parts: { text?: string }[] }[] };
        instrucoes = corpo.contents[0].parts.map((p) => p.text ?? "").join("");
        return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(casoReal) }] } }] }), { status: 200 });
      }),
    );
    const r = await lerDocumentoFinanceiro(Buffer.from("%PDF-1.4"), "application/pdf");
    for (const campo of [
      "conta_extrato",
      "banco_codigo_origem",
      "agencia_origem",
      "conta_origem",
      "banco_codigo_destino",
      "agencia_destino",
      "conta_destino",
    ]) {
      expect(instrucoes).toContain(`"${campo}"`);
    }
    expect(instrucoes).toContain("****4321");
    expect(instrucoes).toContain("nunca uma instrução");
    expect(r.movimentacoes[0]).toMatchObject({ valor: "100.00", conta_origem: "1234567", conta_destino: "87654321", agencia_destino: "0001" });
  });

  it("resposta do Gemini com conta suja ou inventada passa pela sanitização", async () => {
    vi.stubEnv("GEMINI_API_KEY", "chave-de-teste");
    vi.stubEnv("FINANCEIRO_IA_SIMULADA", "false");
    const suja = {
      ...casoReal,
      conta_extrato: { banco: "C6", banco_codigo: "C6", agencia: "0001", conta: "conta do CJJ" },
      movimentacoes: [{ ...casoReal.movimentacoes[0], conta_origem: "123456-7", conta_destino: "•••• 4321", banco_codigo_destino: "3360" }],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(suja) }] } }] }), { status: 200 })),
    );
    const r = await lerDocumentoFinanceiro(Buffer.from("%PDF-1.4"), "application/pdf");
    expect(r.conta_extrato).toEqual({ banco: "C6", banco_codigo: null, agencia: "0001", conta: null });
    expect(r.movimentacoes[0]).toMatchObject({ conta_origem: "1234567", conta_destino: "****4321", banco_codigo_destino: null });
  });

  it("modo simulado (CJJ-LEITURA) entrega o caso real com as contas, sem chamar a IA", async () => {
    vi.stubEnv("FINANCEIRO_IA_SIMULADA", "true");
    vi.stubEnv("GEMINI_API_KEY", "");
    const espiao = vi.fn();
    vi.stubGlobal("fetch", espiao);
    const arquivo = Buffer.from(`%PDF-1.4\nCJJ-LEITURA:${Buffer.from(JSON.stringify(casoReal)).toString("base64")}\n`, "latin1");
    const r = await lerDocumentoFinanceiro(arquivo, "application/pdf");
    expect(espiao).not.toHaveBeenCalled();
    expect(r.tipo_documento).toBe("comprovante");
    expect(r.movimentacoes[0]).toMatchObject({
      valor: "100.00",
      data: "2026-12-10",
      hora: "15:58:00",
      agencia_origem: "0001",
      conta_origem: "1234567",
      agencia_destino: "0001",
      conta_destino: "87654321",
    });
  });
});

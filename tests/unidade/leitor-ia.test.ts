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

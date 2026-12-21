import { beforeEach, describe, expect, it, vi } from "vitest";
import { contaParaTela, esquemaContaCjj, mascararFinal } from "@/modules/financeiro/importacao/contas";
import { mensagemConclusao } from "@/modules/financeiro/importacao/leitura";

/**
 * Contas do CJJ (1.2.0): validação compartilhada com a tela, máscara do que a
 * tela recebe e as Server Actions sem banco (o banco real fica no teste de
 * integração financeiro-contas-acoes).
 */

const rpc = vi.fn();
const sessao = { academia: { id: "00000000-0000-4000-8000-00000000000a" }, usuario: { id: "u" }, permissoes: ["financeiro.ver", "financeiro.importar"] };
let permitido = true;

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ criarClienteServidor: async () => ({ rpc }) }));
vi.mock("@/lib/seguranca/requisicao", () => ({
  dentroDoLimite: async () => true,
  // Mesma regra do módulo real (P0001 = mensagem de negócio em português).
  mensagemErroBanco: (e: { code?: string; message?: string }) =>
    e.code === "P0001" && e.message ? e.message : e.code === "42501" ? "Você não tem permissão para esta ação." : "Não foi possível concluir a operação. Tente novamente.",
}));
vi.mock("@/lib/auth/sessao", () => {
  class ErroPermissao extends Error {
    constructor() {
      super("Você não tem permissão para esta ação.");
    }
  }
  return {
    ErroPermissao,
    exigirPermissao: async () => {
      if (!permitido) throw new ErroPermissao();
      return sessao;
    },
  };
});

const { desativarContaCjj, liberarDocumentoParaReenvio, salvarContaCjj } = await import("@/modules/financeiro/importacao/acoes");

const C6 = { apelido: " C6  principal ", bancoNome: "Banco C6", bancoCodigo: "336", agencia: "0001", conta: "8765432-1" };

beforeEach(() => {
  rpc.mockReset();
  permitido = true;
});

describe("esquema da conta do CJJ (o mesmo da tela)", () => {
  it("limpa e aceita o caso real da C6", () => {
    expect(esquemaContaCjj.parse(C6)).toEqual({ apelido: "C6 principal", bancoNome: "Banco C6", bancoCodigo: "336", agencia: "0001", conta: "87654321" });
    expect(esquemaContaCjj.parse({ ...C6, bancoCodigo: "", apelido: undefined })).toMatchObject({ bancoCodigo: null, apelido: "" });
  });

  it("recusa com mensagem que diz como corrigir", () => {
    const erro = (v: unknown) => {
      const r = esquemaContaCjj.safeParse(v);
      return r.success ? null : r.error.issues[0]?.message;
    };
    expect(erro({ ...C6, conta: "12" })).toBe("Informe a conta com o dígito (ex.: 8765432-1).");
    expect(erro({ ...C6, agencia: "abc" })).toBe("Informe a agência (ex.: 0001).");
    expect(erro({ ...C6, agencia: "1234567" })).toBe("Agência: no máximo 6 dígitos.");
    expect(erro({ ...C6, bancoCodigo: "C6" })).toBe("O código do banco tem 3 dígitos (ex.: 336). Deixe em branco se não souber.");
    expect(erro({ ...C6, bancoNome: "" })).toBe("Informe o nome do banco (ex.: C6 Bank).");
    expect(erro({ ...C6, apelido: "x".repeat(61) })).toBe("Apelido: no máximo 60 caracteres.");
  });
});

describe("o que a tela recebe", () => {
  it("só os últimos dígitos (nunca o número inteiro)", () => {
    expect(mascararFinal("87654321", 4)).toBe("••4321");
    expect(mascararFinal("0001", 2)).toBe("••01");
    expect(mascararFinal("1234", 4)).toBe("••34");
    expect(mascararFinal("", 4)).toBe("");
    const tela = contaParaTela({ id: "i", apelido: "C6 principal", banco_nome: "Banco C6", banco_codigo: "336", agencia: "0001", conta: "87654321" });
    expect(tela).toEqual({ id: "i", apelido: "C6 principal", banco: "Banco C6", bancoCodigo: "336", agenciaMascarada: "••01", contaMascarada: "••4321" });
    expect(JSON.stringify(tela)).not.toContain("87654321");
  });
});

describe("resumo da importação com transferência interna", () => {
  const doc = { status: "processado" as const, tipo_documento: "comprovante", pendencias: 0, cadastradas: 0 };
  it("transferência entre contas do CJJ é reconhecida, não 'nada novo'", () => {
    expect(mensagemConclusao([{ ...doc, transferencias_internas: 1 }])).toEqual({ titulo: "Transferência entre contas do CJJ reconhecida (o saldo não muda)", completa: true });
    expect(mensagemConclusao([{ ...doc, transferencias_internas: 0 }]).titulo).toBe("Nenhuma movimentação nova para cadastrar");
    expect(mensagemConclusao([{ ...doc, cadastradas: 1, transferencias_internas: 1 }]).titulo).toBe("Comprovante cadastrado com sucesso!");
  });
});

describe("Server Actions das contas (sem banco)", () => {
  it("salvarContaCjj: academia da sessão e dados limpos vão para a função do banco", async () => {
    rpc.mockResolvedValue({ data: "id-novo", error: null });
    const r = await salvarContaCjj({ ...C6, academiaId: "outra" } as never);
    expect(r).toEqual({ ok: true, dados: { id: "id-novo" } });
    expect(rpc).toHaveBeenCalledWith("financeiro_conta_salvar", {
      p_academia_id: sessao.academia.id,
      p_apelido: "C6 principal",
      p_banco_nome: "Banco C6",
      p_banco_codigo: "336",
      p_agencia: "0001",
      p_conta: "87654321",
    });
  });

  it("entrada inválida ou sem permissão não chega ao banco", async () => {
    expect(await salvarContaCjj({ ...C6, conta: "" })).toMatchObject({ ok: false });
    expect(await desativarContaCjj("x")).toEqual({ ok: false, erro: "Conta inválida." });
    expect(await liberarDocumentoParaReenvio("x")).toEqual({ ok: false, erro: "Documento inválido." });
    permitido = false;
    const negado = { ok: false, erro: "Você não tem permissão para esta ação." };
    expect(await salvarContaCjj(C6)).toEqual(negado);
    expect(await desativarContaCjj("00000000-0000-4000-8000-000000000001")).toEqual(negado);
    expect(await liberarDocumentoParaReenvio("00000000-0000-4000-8000-000000000001")).toEqual(negado);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("erro do banco vira mensagem limpa; erro inesperado não vaza", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "P0001", message: "No máximo 10 contas." } });
    expect(await salvarContaCjj(C6)).toEqual({ ok: false, erro: "No máximo 10 contas." });
    rpc.mockResolvedValueOnce({ data: null, error: { code: "XX000", message: "detalhe interno do Postgres" } });
    expect(await desativarContaCjj("00000000-0000-4000-8000-000000000001")).toEqual({ ok: false, erro: "Não foi possível concluir a operação. Tente novamente." });
    vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockRejectedValueOnce(new Error("falha de rede com dados"));
    expect(await liberarDocumentoParaReenvio("00000000-0000-4000-8000-000000000001")).toEqual({ ok: false, erro: "Não foi possível concluir a operação." });
  });
});

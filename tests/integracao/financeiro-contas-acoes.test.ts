import { createHash, randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { criarAcademiaTeste, usuarioEquipe, type AcademiaTeste } from "../apoio/supabase";

/**
 * Server Actions das contas do CJJ (1.2.0) contra o Supabase LOCAL.
 *
 * Só a sessão é simulada (quem pede e quais permissões o servidor enxerga); o
 * cliente do banco é o de um usuário real logado, então o RLS e as funções
 * `financeiro_*` do banco valem de verdade. Assim dá para provar as duas
 * travas: a do servidor (exigirPermissao) e a do banco (_exigir, 42501).
 */

type SessaoTeste = { academia: { id: string }; usuario: { id: string }; permissoes: string[] };
const atual: { sessao: SessaoTeste | null; cliente: SupabaseClient | null } = { sessao: null, cliente: null };

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ criarClienteServidor: async () => atual.cliente }));
vi.mock("@/lib/auth/sessao", () => {
  class ErroPermissao extends Error {
    constructor() {
      super("Você não tem permissão para esta ação.");
    }
  }
  return {
    ErroPermissao,
    exigirPermissao: async (p: string) => {
      const s = atual.sessao;
      if (!s || !s.permissoes.includes(p)) throw new ErroPermissao();
      return s;
    },
  };
});

const { desativarContaCjj, estadoImportacao, historicoImportacoes, liberarDocumentoParaReenvio, salvarContaCjj } = await import(
  "@/modules/financeiro/importacao/acoes"
);

const TITULAR = "Jose Carlos da Silva";
const TODAS = ["financeiro.ver", "financeiro.importar"];
const C6 = { apelido: "C6 principal", bancoNome: "Banco C6", bancoCodigo: "336", agencia: "0001", conta: "8765432-1" };

type Ator = { acad: AcademiaTeste; id: string; cliente: SupabaseClient };

async function novaAcademia(): Promise<Ator> {
  const acad = await criarAcademiaTeste(true);
  const a = await usuarioEquipe(acad.id, "administrador");
  const { error } = await a.cliente.rpc("financeiro_configurar_importacao", { p_academia_id: acad.id, p_titulares: [TITULAR], p_conta_exclusiva: true });
  expect(error).toBeNull();
  return { acad, ...a };
}

function como(ator: Ator, permissoes: string[] = TODAS) {
  atual.sessao = { academia: { id: ator.acad.id }, usuario: { id: ator.id }, permissoes };
  atual.cliente = ator.cliente;
}

async function contasNoBanco(ator: Ator) {
  const { data } = await ator.cliente.from("financeiro_contas").select("id, ativa").eq("academia_id", ator.acad.id);
  return data ?? [];
}

async function importar(ator: Ator, leitura: unknown, conteudo = randomUUID()) {
  const c = ator.cliente;
  const { data: lote } = await c.rpc("financeiro_importacao_iniciar", { p_academia_id: ator.acad.id });
  const { data: doc } = await c.rpc("financeiro_importacao_documento", {
    p_importacao_id: lote,
    p_nome: "comprovante.pdf",
    p_tipo: "application/pdf",
    p_tamanho: 100,
    p_sha256: createHash("sha256").update(conteudo).digest("hex"),
  });
  const d = doc as { id: string };
  const r = await c.rpc("financeiro_importacao_processar", { p_documento_id: d.id, p_caminho: `${ator.acad.id}/importacoes/${lote}/${d.id}.pdf`, p_leitura: leitura });
  expect(r.error).toBeNull();
  return d.id;
}

const pix = (extra: Record<string, unknown>) => ({
  valor: "100.00",
  natureza: "desconhecida",
  data: "2026-12-10",
  hora: "15:58:00",
  pagador: TITULAR,
  recebedor: TITULAR,
  forma: "pix",
  situacao: "concluida",
  saldo: false,
  e2e_id: `E${randomUUID().replace(/-/g, "").slice(0, 31)}`,
  ...extra,
});
const comprovante = (itens: unknown[]) => ({ tipo_documento: "comprovante", legivel: true, titular_extrato: null, conta_extrato: null, movimentacoes: itens });

beforeEach(() => {
  atual.sessao = null;
  atual.cliente = null;
});

describe("ações das contas do CJJ", () => {
  it("caminho feliz: cadastra a C6, a tela recebe só a conta mascarada, desativa e some da lista", async () => {
    const a = await novaAcademia();
    como(a);
    const salvo = await salvarContaCjj(C6);
    expect(salvo.ok).toBe(true);

    const estado = await estadoImportacao();
    if (!estado.ok) throw new Error(estado.erro);
    expect(estado.dados.contas).toEqual([
      { id: (salvo as { dados: { id: string } }).dados.id, apelido: "C6 principal", banco: "Banco C6", bancoCodigo: "336", agenciaMascarada: "••01", contaMascarada: "••4321" },
    ]);
    // O número inteiro nunca chega à tela.
    expect(JSON.stringify(estado)).not.toMatch(/87654321|8765432|0001/);

    expect(await salvarContaCjj({ ...C6, conta: "87654321", apelido: "" })).toEqual({ ok: false, erro: "Conta já cadastrada." });

    const id = (salvo as { dados: { id: string } }).dados.id;
    expect(await desativarContaCjj(id)).toEqual({ ok: true });
    const depois = await estadoImportacao();
    expect(depois.ok && depois.dados.contas).toEqual([]);
    // Desativar não apaga.
    expect(await contasNoBanco(a)).toEqual([{ id, ativa: false }]);
  });

  it("validação no servidor: entrada inválida é recusada com mensagem clara e nada muda no banco", async () => {
    const a = await novaAcademia();
    como(a);
    const casos: [Record<string, unknown>, string][] = [
      [{ ...C6, conta: "12" }, "Informe a conta com o dígito (ex.: 8765432-1)."],
      [{ ...C6, agencia: "" }, "Informe a agência (ex.: 0001)."],
      [{ ...C6, bancoNome: " " }, "Informe o nome do banco (ex.: C6 Bank)."],
      [{ ...C6, bancoCodigo: "33" }, "O código do banco tem 3 dígitos (ex.: 336). Deixe em branco se não souber."],
      [{ ...C6, conta: "1".repeat(21) }, "Conta: no máximo 20 dígitos."],
    ];
    for (const [entrada, erro] of casos) {
      expect(await salvarContaCjj(entrada as never)).toEqual({ ok: false, erro });
    }
    expect(await salvarContaCjj(null as never)).toMatchObject({ ok: false });
    expect(await desativarContaCjj("nao-e-uuid")).toEqual({ ok: false, erro: "Conta inválida." });
    expect(await liberarDocumentoParaReenvio("nao-e-uuid")).toEqual({ ok: false, erro: "Documento inválido." });
    expect(await contasNoBanco(a)).toEqual([]);
  });

  it("isolamento: a academia B não vê, não desativa e não grava contas na academia A, nem trocando o ID", async () => {
    const a = await novaAcademia();
    const b = await novaAcademia();
    como(a);
    const salvo = await salvarContaCjj(C6);
    const idA = (salvo as { dados: { id: string } }).dados.id;

    como(b);
    const estadoB = await estadoImportacao();
    expect(estadoB.ok && estadoB.dados.contas).toEqual([]);
    expect(await desativarContaCjj(idA)).toEqual({ ok: false, erro: "Você não tem permissão para esta ação." });
    // Um campo de academia vindo da tela é ignorado: a academia vem da sessão.
    const forcado = await salvarContaCjj({ ...C6, conta: "11112222", academiaId: a.acad.id } as never);
    expect(forcado.ok).toBe(true);

    como(a);
    expect(await contasNoBanco(a)).toEqual([{ id: idA, ativa: true }]);
    expect((await contasNoBanco(b)).length).toBe(1);
  });

  it("permissão negada: sem financeiro.importar o servidor recusa; e o banco recusa mesmo se o servidor falhar", async () => {
    const a = await novaAcademia();
    como(a);
    const idA = ((await salvarContaCjj(C6)) as { dados: { id: string } }).dados.id;

    // 1ª trava (servidor): sessão só com financeiro.ver.
    como(a, ["financeiro.ver"]);
    const negado = { ok: false, erro: "Você não tem permissão para esta ação." };
    expect(await estadoImportacao()).toEqual(negado);
    expect(await salvarContaCjj({ ...C6, conta: "33334444" })).toEqual(negado);
    expect(await desativarContaCjj(idA)).toEqual(negado);
    expect(await liberarDocumentoParaReenvio(randomUUID())).toEqual(negado);

    // 2ª trava (banco): usuário "administrativo" real, com uma sessão que (por erro
    // hipotético do servidor) diz ter financeiro.importar. O banco barra (42501).
    const adm = await usuarioEquipe(a.acad.id, "administrativo");
    como({ acad: a.acad, ...adm });
    expect(await salvarContaCjj({ ...C6, conta: "33334444" })).toEqual(negado);
    expect(await desativarContaCjj(idA)).toEqual(negado);

    como(a);
    expect(await contasNoBanco(a)).toEqual([{ id: idA, ativa: true }]);
  });

  it("histórico mostra transferências internas e libera para novo envio só o documento sem lançamento nem pendência", async () => {
    const a = await novaAcademia();
    como(a);
    expect((await salvarContaCjj(C6)).ok).toBe(true);
    expect((await salvarContaCjj({ apelido: "XP", bancoNome: "XP Investimentos", bancoCodigo: "102", agencia: "0001", conta: "1234567" })).ok).toBe(true);

    const interna = await importar(
      a,
      comprovante([pix({ banco_origem: "XP Investimentos", banco_codigo_origem: "102", agencia_origem: "0001", conta_origem: "1234567", banco_destino: "Banco C6 S.A.", banco_codigo_destino: "336", agencia_destino: "0001", conta_destino: "87654321" })]),
    );
    const conteudo = randomUUID();
    const soIgnorada = await importar(a, comprovante([pix({ situacao: "agendada" })]), conteudo);

    const h = await historicoImportacoes();
    if (!h.ok) throw new Error(h.erro);
    const docs = h.dados.lotes.flatMap((l) => l.documentos);
    expect(docs.find((d) => d.id === interna)).toMatchObject({ transferencias_internas: 1, cadastradas: 0, pendencias: 0 });
    expect(docs.find((d) => d.id === soIgnorada)).toMatchObject({ ignoradas: 1, transferencias_internas: 0, podeLiberar: true });

    expect(await liberarDocumentoParaReenvio(soIgnorada)).toEqual({ ok: true });
    expect(await liberarDocumentoParaReenvio(soIgnorada)).toEqual({
      ok: false,
      erro: "Este documento já pode ser enviado de novo ou ainda está em processamento.",
    });

    // Documento com lançamento: o banco recusa com mensagem clara.
    const comLancamento = await importar(a, comprovante([pix({ banco_origem: "Banco Fictício", agencia_origem: "0001", conta_origem: "99887766", banco_destino: "Banco C6 S.A.", agencia_destino: "0001", conta_destino: "87654321" })]));
    expect(await liberarDocumentoParaReenvio(comLancamento)).toEqual({
      ok: false,
      erro: "Este documento gerou lançamentos ou pendências e não pode ser reenviado.",
    });

    // Outra academia não libera documento desta.
    const b = await novaAcademia();
    como(b);
    expect(await liberarDocumentoParaReenvio(interna)).toEqual({ ok: false, erro: "Você não tem permissão para esta ação." });
  });
});

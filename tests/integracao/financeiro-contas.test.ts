import { createHash, randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { anonimo, criarAcademiaTeste, servico, usuarioEquipe, type AcademiaTeste } from "../apoio/supabase";

/**
 * Contas do CJJ na importação (versão 1.2.0, migration 0016).
 * A conta (banco + agência + conta) é o critério principal para saber de que
 * lado está o CJJ; o nome do titular é a reserva; "mesmo nome dos dois lados"
 * sem prova pela conta vira pendência. A leitura da IA é simulada.
 */

// Titular e contas do caso real relatado pelo responsável (o próprio titular do CJJ).
const TITULAR = "Jose Carlos da Silva";
const MESMO_NOME = "Pix entre contas com o mesmo nome. Confirme se é aporte, retirada ou transferência entre contas do CJJ.";
const DUVIDA = "Conta do CJJ não confirmada (conta mascarada, banco ilegível ou mais de uma conta do CJJ possível). Confirme a movimentação.";

type Item = Record<string, unknown>;
const e2e = () => `E${randomUUID().replace(/-/g, "").slice(0, 31)}`;
const pix = (extra: Item = {}): Item => ({
  valor: "100.00",
  natureza: "desconhecida",
  data: "2026-12-10",
  hora: "15:58:00",
  pagador: TITULAR,
  recebedor: TITULAR,
  banco_origem: null,
  banco_destino: null,
  banco_codigo_origem: null,
  agencia_origem: null,
  conta_origem: null,
  banco_codigo_destino: null,
  agencia_destino: null,
  conta_destino: null,
  forma: "pix",
  situacao: "concluida",
  saldo: false,
  e2e_id: e2e(),
  ...extra,
});
const DA_XP = { banco_origem: "XP Investimentos", agencia_origem: "0001", conta_origem: "1234567" };
const PARA_C6 = { banco_destino: "Banco C6 S.A.", agencia_destino: "0001", conta_destino: "87654321" };
const comprovante = (itens: Item[]) => ({ tipo_documento: "comprovante", legivel: true, titular_extrato: null, conta_extrato: null, movimentacoes: itens });

async function novaAcademia(contas: { banco: string; codigo?: string | null; agencia: string; conta: string }[] = [{ banco: "Banco C6", codigo: "336", agencia: "0001", conta: "87654321" }]) {
  const acad = await criarAcademiaTeste(true);
  const a = await usuarioEquipe(acad.id, "administrador");
  const { error } = await a.cliente.rpc("financeiro_configurar_importacao", { p_academia_id: acad.id, p_titulares: [TITULAR], p_conta_exclusiva: true });
  expect(error).toBeNull();
  for (const c of contas) {
    const r = await a.cliente.rpc("financeiro_conta_salvar", {
      p_academia_id: acad.id,
      p_apelido: `${c.banco} principal`,
      p_banco_nome: c.banco,
      p_banco_codigo: c.codigo ?? null,
      p_agencia: c.agencia,
      p_conta: c.conta,
    });
    expect(r.error).toBeNull();
  }
  return { acad, admin: a.cliente };
}

async function importar(cliente: SupabaseClient, acad: AcademiaTeste, leitura: unknown, conteudo: string = randomUUID()) {
  const { data: lote, error: e1 } = await cliente.rpc("financeiro_importacao_iniciar", { p_academia_id: acad.id });
  expect(e1).toBeNull();
  const sha = createHash("sha256").update(conteudo).digest("hex");
  const { data: doc, error: e2 } = await cliente.rpc("financeiro_importacao_documento", {
    p_importacao_id: lote,
    p_nome: "comprovante.pdf",
    p_tipo: "application/pdf",
    p_tamanho: 100,
    p_sha256: sha,
  });
  expect(e2).toBeNull();
  const d = doc as { id: string; duplicado: boolean };
  if (d.duplicado) return { duplicado: true as const };
  const r = await cliente.rpc("financeiro_importacao_processar", {
    p_documento_id: d.id,
    p_caminho: `${acad.id}/importacoes/${lote}/${d.id}.pdf`,
    p_leitura: leitura,
  });
  expect(r.error).toBeNull();
  return { duplicado: false as const, ...(r.data as Record<string, number | string>), documentoId: d.id };
}

async function saldo(cliente: SupabaseClient, acad: AcademiaTeste) {
  const { data } = await cliente.rpc("financeiro_resumo", { p_academia_id: acad.id, p_de: null, p_ate: null });
  return (data as { saldo: string }).saldo;
}

async function motivos(cliente: SupabaseClient, documentoId: string) {
  const { data } = await cliente.from("financeiro_pendencias").select("motivo, dados").eq("documento_id", documentoId);
  return data ?? [];
}

describe("contas do CJJ: comprovantes", () => {
  it("caso real: Pix de R$ 100,00 do titular (XP) para a conta do CJJ (C6) vira ENTRADA", async () => {
    const { acad, admin } = await novaAcademia();
    const item = pix({ ...DA_XP, ...PARA_C6 });
    const r = await importar(admin, acad, comprovante([item]));
    expect(r).toMatchObject({ cadastradas: 1, pendencias: 0, ignoradas: 0, transferencias_internas: 0, total_entradas: "100.00" });
    const { data } = await servico()
      .from("financeiro_movimentacoes")
      .select("tipo, valor, nome_pessoa, data_movimentacao, origem")
      .eq("e2e_id", String(item.e2e_id).toUpperCase())
      .single();
    expect(data).toMatchObject({ tipo: "entrada", valor: 100, nome_pessoa: TITULAR, data_movimentacao: "2026-12-10", origem: "importacao" });
    expect(await saldo(admin, acad)).toBe("100.00");
  });

  it("o inverso (C6 do CJJ para a XP do titular) vira SAÍDA", async () => {
    const { acad, admin } = await novaAcademia();
    const r = await importar(
      admin,
      acad,
      comprovante([pix({ banco_origem: "C6 Bank", agencia_origem: "0001", conta_origem: "87654321", banco_destino: "XP", agencia_destino: "0001", conta_destino: "1234567", descricao: "Reembolso" })]),
    );
    expect(r).toMatchObject({ cadastradas: 1, total_saidas: "100.00" });
  });

  it("entre duas contas do CJJ: nenhum lançamento, conta como transferência interna e o saldo não muda", async () => {
    const { acad, admin } = await novaAcademia([
      { banco: "Banco C6", codigo: "336", agencia: "0001", conta: "87654321" },
      { banco: "Banco Inter", codigo: "077", agencia: "0001", conta: "1234567" },
    ]);
    const r = await importar(admin, acad, comprovante([pix({ banco_origem: "Inter", agencia_origem: "0001", conta_origem: "1234567", ...PARA_C6 })]));
    expect(r).toMatchObject({ cadastradas: 0, pendencias: 0, ignoradas: 0, transferencias_internas: 1 });
    expect(await saldo(admin, acad)).toBe("0.00");
    const { data } = await admin.from("financeiro_importacao_documentos").select("transferencias_internas").eq("id", (r as { documentoId: string }).documentoId).single();
    expect(data?.transferencias_internas).toBe(1);
  });

  it("mesmo nome dos dois lados e sem conta legível vira PENDÊNCIA (com e sem contas cadastradas)", async () => {
    for (const contas of [undefined, []]) {
      const { acad, admin } = await novaAcademia(contas);
      const r = await importar(admin, acad, comprovante([pix()]));
      expect(r).toMatchObject({ cadastradas: 0, pendencias: 1, ignoradas: 0 });
      expect((await motivos(admin, (r as { documentoId: string }).documentoId)).map((p) => p.motivo)).toEqual([MESMO_NOME]);
    }
  });

  it("conta mascarada com o banco certo vira entrada; mascarada sem banco vira pendência", async () => {
    const { acad, admin } = await novaAcademia();
    const ok = await importar(admin, acad, comprovante([pix({ ...DA_XP, banco_destino: "C6", conta_destino: "****4321" })]));
    expect(ok).toMatchObject({ cadastradas: 1 });
    const semBanco = await importar(admin, acad, comprovante([pix({ ...DA_XP, conta_destino: "****4321" })]));
    expect(semBanco).toMatchObject({ cadastradas: 0, pendencias: 1 });
    expect((await motivos(admin, (semBanco as { documentoId: string }).documentoId)).map((p) => p.motivo)).toEqual([DUVIDA]);
  });

  it("mesma agência e mesmo número de conta, mas outro banco: não é do CJJ", async () => {
    const { acad, admin } = await novaAcademia();
    const r = await importar(admin, acad, comprovante([pix({ pagador: "Maria Fictícia", banco_destino: "Nubank", agencia_destino: "0001", conta_destino: "87654321" })]));
    expect(r).toMatchObject({ cadastradas: 0, pendencias: 1 });
    expect((await motivos(admin, (r as { documentoId: string }).documentoId)).map((p) => p.motivo)).toEqual([
      "Movimentação não identificada como do CJJ (titular não encontrado).",
    ]);
  });

  it("conta com dígito separado (8765432-1) e código do banco conferem", async () => {
    const { acad, admin } = await novaAcademia();
    const r = await importar(admin, acad, comprovante([pix({ ...DA_XP, banco_codigo_destino: "336", agencia_destino: "1", conta_destino: "8765432-1" })]));
    expect(r).toMatchObject({ cadastradas: 1, total_entradas: "100.00" });
  });

  it("sem contas cadastradas, entrada e saída pelo nome continuam funcionando", async () => {
    const { acad, admin } = await novaAcademia([]);
    const r = await importar(admin, acad, comprovante([pix({ pagador: "Ana Fictícia", valor: "40.00" }), pix({ recebedor: "Loja Fictícia", valor: "15.00" })]));
    expect(r).toMatchObject({ cadastradas: 2, total_entradas: "40.00", total_saidas: "15.00" });
  });

  it("pendência guarda só os 4 últimos dígitos das contas", async () => {
    const { acad, admin } = await novaAcademia();
    const r = await importar(admin, acad, comprovante([pix({ ...DA_XP, conta_destino: "****4321" })]));
    const [p] = await motivos(admin, (r as { documentoId: string }).documentoId);
    expect(p.dados).toMatchObject({ conta_origem: "****4567", conta_destino: "****4321" });
    expect(JSON.stringify(p.dados)).not.toContain("1234567");
  });
});

describe("contas do CJJ: extratos", () => {
  const extrato = (movs: Item[], conta: Item | null, titular = TITULAR) => ({ tipo_documento: "extrato", legivel: true, titular_extrato: titular, conta_extrato: conta, movimentacoes: movs });
  const C6 = { banco: "C6 Bank", banco_codigo: null, agencia: "0001", conta: "87654321" };

  it("extrato da conta do CJJ vale mesmo com o nome de outro titular", async () => {
    const { acad, admin } = await novaAcademia();
    const r = await importar(admin, acad, extrato([pix({ natureza: "credito", pagador: "Ana Fictícia", recebedor: null, e2e_id: null, identificador: "EXT1" })], C6, "Outro Nome Qualquer"));
    expect(r).toMatchObject({ cadastradas: 1, total_entradas: "100.00" });
    // Conta legível de outro banco: extrato não é do CJJ, mesmo com o nome do titular.
    const outro = await importar(admin, acad, extrato([pix({ natureza: "credito", pagador: "Ana Fictícia", recebedor: null, identificador: "EXT2" })], { ...C6, banco: "XP" }));
    expect(outro).toMatchObject({ cadastradas: 0, pendencias: 1 });
  });

  it("crédito do próprio titular no extrato do CJJ: entrada com uma conta só; pendência com duas", async () => {
    const umaConta = await novaAcademia();
    const r1 = await importar(umaConta.admin, umaConta.acad, extrato([pix({ natureza: "credito", recebedor: null, identificador: "EXT3" })], C6));
    expect(r1).toMatchObject({ cadastradas: 1, total_entradas: "100.00" });

    const duas = await novaAcademia([
      { banco: "Banco C6", codigo: "336", agencia: "0001", conta: "87654321" },
      { banco: "Banco Inter", agencia: "0001", conta: "1234567" },
    ]);
    const r2 = await importar(duas.admin, duas.acad, extrato([pix({ natureza: "credito", recebedor: null, identificador: "EXT4" })], C6));
    expect(r2).toMatchObject({ cadastradas: 0, pendencias: 1 });
    // Com a conta de origem legível e do CJJ: transferência interna.
    const r3 = await importar(duas.admin, duas.acad, extrato([pix({ natureza: "credito", recebedor: null, banco_origem: "Inter", conta_origem: "1234567", identificador: "EXT5" })], C6));
    expect(r3).toMatchObject({ cadastradas: 0, pendencias: 0, transferencias_internas: 1 });
  });

  it("extrato sem conta legível cai no nome; crédito do titular sem prova vira pendência", async () => {
    const { acad, admin } = await novaAcademia();
    const r = await importar(
      admin,
      acad,
      extrato([pix({ natureza: "credito", pagador: "Bruno Fictício", recebedor: null, identificador: "EXT6" }), pix({ natureza: "credito", recebedor: null, identificador: "EXT7" })], null),
    );
    expect(r).toMatchObject({ cadastradas: 1, pendencias: 1, ignoradas: 0 });
  });
});

describe("contas do CJJ: cadastro, liberação e segurança", () => {
  it("recusa conta repetida (inclusive com dígito separado) e mais de 10 contas; desativar tira a conta da regra", async () => {
    const { acad, admin } = await novaAcademia();
    const salvar = (banco: string, agencia: string, conta: string) =>
      admin.rpc("financeiro_conta_salvar", { p_academia_id: acad.id, p_apelido: null, p_banco_nome: banco, p_banco_codigo: null, p_agencia: agencia, p_conta: conta });
    expect((await salvar("C6 Bank", "1", "8765432-1")).error?.message).toBe("Conta já cadastrada.");
    expect((await salvar("", "1", "123")).error?.message).toBe("Banco, agência e conta são obrigatórios.");
    for (let i = 0; i < 9; i++) expect((await salvar("Banco Fictício", "0001", `5550${i}000`)).error).toBeNull();
    expect((await salvar("Banco Fictício", "0001", "99999999")).error?.message).toBe("No máximo 10 contas.");

    const { data: c6 } = await admin.from("financeiro_contas").select("id, banco_codigo").eq("academia_id", acad.id).eq("conta", "87654321").single();
    expect(c6?.banco_codigo).toBe("336");
    expect((await admin.rpc("financeiro_conta_desativar", { p_conta_id: c6!.id })).error).toBeNull();
    // Sem a C6 ativa, o caso real volta a depender do nome: mesmo nome dos dois lados = pendência.
    const r = await importar(admin, acad, comprovante([pix({ ...DA_XP, ...PARA_C6 })]));
    expect(r).toMatchObject({ cadastradas: 0, pendencias: 1 });
  });

  it("libera para novo envio só o documento sem lançamento e sem pendência", async () => {
    const { acad, admin } = await novaAcademia();
    const conteudo = randomUUID();
    const so_ignoradas = await importar(admin, acad, comprovante([pix({ situacao: "agendada" })]), conteudo);
    expect(so_ignoradas).toMatchObject({ cadastradas: 0, pendencias: 0, ignoradas: 1 });
    expect(await importar(admin, acad, comprovante([]), conteudo)).toEqual({ duplicado: true });
    const docId = (so_ignoradas as { documentoId: string }).documentoId;

    // Sem permissão ou de outra academia: 42501.
    const administrativo = (await usuarioEquipe(acad.id, "administrativo")).cliente;
    const outra = await novaAcademia();
    for (const c of [administrativo, outra.admin]) {
      expect((await c.rpc("financeiro_documento_liberar", { p_documento_id: docId })).error?.code).toBe("42501");
    }

    expect((await admin.rpc("financeiro_documento_liberar", { p_documento_id: docId })).error).toBeNull();
    expect((await admin.rpc("financeiro_documento_liberar", { p_documento_id: docId })).error?.code).toBe("P0001");
    expect(await importar(admin, acad, comprovante([pix({ ...DA_XP, ...PARA_C6 })]), conteudo)).toMatchObject({ duplicado: false, cadastradas: 1 });

    // Documento com lançamento ou com pendência aberta: recusa.
    const comLancamento = await importar(admin, acad, comprovante([pix({ ...DA_XP, ...PARA_C6 })]));
    const comPendencia = await importar(admin, acad, comprovante([pix()]));
    for (const r of [comLancamento, comPendencia]) {
      const e = (await admin.rpc("financeiro_documento_liberar", { p_documento_id: (r as { documentoId: string }).documentoId })).error;
      expect(e?.message).toBe("Este documento gerou lançamentos ou pendências e não pode ser reenviado.");
    }
  });

  it("contas: só quem tem financeiro.ver lê, só por função se grava, outra academia não vê", async () => {
    const { acad, admin } = await novaAcademia();
    expect(((await admin.from("financeiro_contas").select("id").eq("academia_id", acad.id)).data ?? []).length).toBe(1);

    const administrativo = (await usuarioEquipe(acad.id, "administrativo")).cliente;
    const professor = (await usuarioEquipe(acad.id, "professor")).cliente;
    const outra = await novaAcademia([]);
    for (const c of [administrativo, professor, outra.admin]) {
      expect((await c.from("financeiro_contas").select("id").eq("academia_id", acad.id)).data).toEqual([]);
      const r = await c.rpc("financeiro_conta_salvar", { p_academia_id: acad.id, p_apelido: "x", p_banco_nome: "Banco Fictício", p_banco_codigo: null, p_agencia: "1", p_conta: "1234" });
      expect(r.error?.code).toBe("42501");
    }
    const { data: conta } = await admin.from("financeiro_contas").select("id").eq("academia_id", acad.id).single();
    expect((await outra.admin.rpc("financeiro_conta_desativar", { p_conta_id: conta!.id })).error?.code).toBe("42501");

    // Escrita direta bloqueada, até para o Administrador.
    const ins = await admin.from("financeiro_contas").insert({ academia_id: acad.id, apelido: "x", banco_nome: "Banco", agencia: "1", conta: "1234" });
    expect(ins.error?.code).toBe("42501");
    const upd = await admin.from("financeiro_contas").update({ ativa: false }).eq("academia_id", acad.id).select();
    expect(upd.error?.code ?? (upd.data ?? []).length).not.toBe(1);
    // Utilitário interno não é exposto.
    expect((await admin.rpc("_financeiro_conta_do_cjj", { p_academia_id: acad.id, p_banco_codigo: "336", p_banco_nome: null, p_agencia: "1", p_conta: "87654321" })).error).not.toBeNull();

    const anon = anonimo();
    expect((await anon.from("financeiro_contas").select("id").limit(1)).data ?? []).toEqual([]);
    expect((await anon.rpc("financeiro_conta_salvar", { p_academia_id: acad.id, p_apelido: "x", p_banco_nome: "Banco", p_banco_codigo: null, p_agencia: "1", p_conta: "1234" })).error).not.toBeNull();
  });
});

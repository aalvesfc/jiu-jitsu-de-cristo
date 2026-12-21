import { createHash, randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { anonimo, criarAcademiaTeste, servico, usuarioEquipe, type AcademiaTeste } from "../apoio/supabase";

/**
 * Regras da importação automática no banco. A leitura da IA é simulada aqui
 * (o JSON que o servidor envia depois de validar a resposta do Gemini).
 */

const TITULAR = "Felipe Alves Tesoureiro";

type Item = Record<string, unknown>;
const pix = (extra: Item = {}): Item => ({
  valor: "100.00",
  natureza: "desconhecida",
  data: "2026-12-01",
  hora: "10:00:00",
  pagador: `Pagador ${randomUUID().slice(0, 6)}`,
  recebedor: TITULAR,
  banco_origem: "Banco A",
  banco_destino: "Banco B",
  forma: "pix",
  situacao: "concluida",
  saldo: false,
  e2e_id: `E${randomUUID().replace(/-/g, "").slice(0, 31)}`,
  ...extra,
});
const comprovante = (itens: Item[], extra: Item = {}) => ({ tipo_documento: "comprovante", legivel: true, titular_extrato: null, movimentacoes: itens, ...extra });

async function novaAcademia() {
  const acad = await criarAcademiaTeste(true);
  const a = await usuarioEquipe(acad.id, "administrador");
  const { error } = await a.cliente.rpc("financeiro_configurar_importacao", { p_academia_id: acad.id, p_titulares: [TITULAR], p_conta_exclusiva: true });
  expect(error).toBeNull();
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

describe("importação automática", () => {
  let ctx: { acad: AcademiaTeste; admin: SupabaseClient };
  beforeAll(async () => {
    ctx = await novaAcademia();
  });

  it("comprovantes que somam R$ 800,00 viram saldo de R$ 800,00 e a reimportação não duplica", async () => {
    const { acad, admin } = await novaAcademia();
    const valores = ["150.00", "250.50", "99.50", "300.00"];
    const leituras = valores.map((v) => comprovante([pix({ valor: v })]));
    for (const [i, l] of leituras.entries()) {
      const r = await importar(admin, acad, l, `arquivo-${i}`);
      expect(r).toMatchObject({ cadastradas: 1, pendencias: 0 });
    }
    expect(await saldo(admin, acad)).toBe("800.00");

    // Mesmos arquivos de novo: barrados pelo SHA-256.
    for (const [i, l] of leituras.entries()) expect((await importar(admin, acad, l, `arquivo-${i}`)).duplicado).toBe(true);
    // Mesmas transações em arquivos diferentes (ex.: print da tela): barradas pelo EndToEndId.
    for (const l of leituras) expect(await importar(admin, acad, l)).toMatchObject({ cadastradas: 0, duplicidades: 1 });
    expect(await saldo(admin, acad)).toBe("800.00");

    // O print extra ficou vinculado como segundo comprovante, sem duplicar valor.
    const { data } = await admin.from("financeiro_listagem").select("comprovantes").eq("academia_id", acad.id);
    expect((data ?? []).every((m) => m.comprovantes === 2)).toBe(true);
  });

  it("cadastra entrada sem confirmação, com descrição padrão, forma e dados bancários", async () => {
    const { acad, admin } = ctx;
    const item = pix({ pagador: "Maria da Silva", valor: "45.90" });
    const r = await importar(admin, acad, comprovante([item]));
    expect(r).toMatchObject({ cadastradas: 1, total_entradas: "45.90" });
    const { data } = await servico()
      .from("financeiro_movimentacoes")
      .select("tipo, descricao, nome_pessoa, forma_pagamento, origem, status, e2e_id, banco_origem, hora_movimentacao")
      .eq("e2e_id", String(item.e2e_id).toUpperCase())
      .single();
    expect(data).toMatchObject({
      tipo: "entrada",
      descricao: "Contribuição para compra do tatame",
      nome_pessoa: "Maria da Silva",
      forma_pagamento: "pix",
      origem: "importacao",
      status: "confirmado",
      banco_origem: "Banco A",
      hora_movimentacao: "10:00:00",
    });
  });

  it("identifica saída quando o titular paga; mesmo nome dos dois lados vira pendência (não é mais ignorado)", async () => {
    const { acad, admin } = ctx;
    const r = await importar(
      admin,
      acad,
      comprovante([
        pix({ pagador: "felipe  ALVES tesoureiro", recebedor: "Loja do Tatame", valor: "30.00", forma: "cartao", descricao: "Compra de fita" }),
        pix({ pagador: TITULAR, recebedor: TITULAR }),
      ]),
    );
    // Desde a 1.2.0 (migration 0016): sem conta para provar, "titular para titular" pode ser aporte
    // ou retirada, então vai para pendência em vez de ser ignorado em silêncio.
    expect(r).toMatchObject({ cadastradas: 1, ignoradas: 0, pendencias: 1, total_saidas: "30.00" });
  });

  it("não cadastra agendados, pendentes, cancelados, recusados nem linhas de saldo", async () => {
    const { acad, admin } = ctx;
    const antes = await saldo(admin, acad);
    const r = await importar(
      admin,
      acad,
      comprovante([
        pix({ situacao: "agendada" }),
        pix({ situacao: "pendente" }),
        pix({ situacao: "cancelada" }),
        pix({ situacao: "recusada" }),
        pix({ saldo: true }),
      ]),
    );
    expect(r).toMatchObject({ cadastradas: 0, ignoradas: 5, pendencias: 0 });
    expect(await saldo(admin, acad)).toBe(antes);
  });

  it("movimentações pessoais, sem valor, sem data ou ilegíveis viram pendência sem afetar o saldo", async () => {
    const { acad, admin } = ctx;
    const antes = await saldo(admin, acad);
    const r = await importar(
      admin,
      acad,
      comprovante([
        pix({ pagador: "Fulano", recebedor: "Beltrano" }),
        pix({ valor: null }),
        pix({ data: null }),
        pix({ data: "2099-01-01" }),
        pix({ pagador: null }),
        pix({ situacao: "desconhecida" }),
      ]),
    );
    expect(r).toMatchObject({ cadastradas: 0, pendencias: 6 });
    const ilegivel = await importar(admin, acad, { tipo_documento: "comprovante", legivel: false, movimentacoes: [] });
    expect(ilegivel).toMatchObject({ cadastradas: 0, pendencias: 1 });
    const outro = await importar(admin, acad, { tipo_documento: "outro", legivel: true, movimentacoes: [pix()] });
    expect(outro).toMatchObject({ cadastradas: 0, pendencias: 1 });
    expect(await saldo(admin, acad)).toBe(antes);
    const { data } = await admin.from("financeiro_pendencias").select("motivo").eq("documento_id", (r as { documentoId: string }).documentoId);
    expect(data?.map((p) => p.motivo)).toContain("Movimentação não identificada como do CJJ (titular não encontrado).");
  });

  it("extrato: créditos viram entradas, débitos viram saídas; extrato de outra conta vira pendência", async () => {
    const { acad, admin } = await novaAcademia();
    const extrato = {
      tipo_documento: "extrato",
      legivel: true,
      titular_extrato: TITULAR.toUpperCase(),
      movimentacoes: [
        pix({ natureza: "credito", recebedor: null, pagador: "Ana", valor: "200.00", e2e_id: null, hora: null, identificador: "DOC1" }),
        pix({ natureza: "credito", recebedor: null, pagador: "Bruno", valor: "50.00", e2e_id: null, hora: null, identificador: "DOC2" }),
        pix({ natureza: "debito", pagador: null, recebedor: "Loja", valor: "70.00", e2e_id: null, hora: null, identificador: "DOC3" }),
        pix({ natureza: "credito", saldo: true, valor: "999.00" }),
      ],
    };
    expect(await importar(admin, acad, extrato)).toMatchObject({ cadastradas: 3, ignoradas: 1, tipo_documento: "extrato" });
    expect(await saldo(admin, acad)).toBe("180.00");
    // Mesmo extrato exportado de novo (outro arquivo): identificadores barram.
    expect(await importar(admin, acad, extrato)).toMatchObject({ cadastradas: 0, duplicidades: 3 });
    expect(await saldo(admin, acad)).toBe("180.00");

    const deOutro = { ...extrato, titular_extrato: "Outra Pessoa", movimentacoes: [pix({ natureza: "credito", identificador: "X9" })] };
    expect(await importar(admin, acad, deOutro)).toMatchObject({ cadastradas: 0, pendencias: 1 });
  });

  it("conta não exclusiva: linhas de extrato vão para pendência; comprovante enviado é cadastrado", async () => {
    const { acad, admin } = await novaAcademia();
    await admin.rpc("financeiro_configurar_importacao", { p_academia_id: acad.id, p_titulares: [TITULAR], p_conta_exclusiva: false });
    const extrato = { tipo_documento: "extrato", legivel: true, titular_extrato: TITULAR, movimentacoes: [pix({ natureza: "credito" })] };
    expect(await importar(admin, acad, extrato)).toMatchObject({ cadastradas: 0, pendencias: 1 });
    expect(await importar(admin, acad, comprovante([pix()]))).toMatchObject({ cadastradas: 1 });
  });

  it("possível duplicidade com lançamento manual vira pendência; mesmo valor de pessoas diferentes é cadastrado", async () => {
    const { acad, admin } = await novaAcademia();
    await admin.rpc("financeiro_salvar", {
      p_academia_id: acad.id,
      p_movimentacao_id: null,
      p_dados: { tipo: "entrada", nome_pessoa: "João Manual", valor: "60.00", data_movimentacao: "2026-12-01", descricao: "Contribuição", forma_pagamento: "pix", chave_envio: randomUUID() },
      p_confirmar_duplicidade: false,
      p_confirmar_saldo: false,
    });
    const r = await importar(admin, acad, comprovante([pix({ pagador: "joão manual", valor: "60.00" }), pix({ pagador: "Outra Pessoa", valor: "60.00" })]));
    expect(r).toMatchObject({ cadastradas: 1, pendencias: 1 });
    expect(await saldo(admin, acad)).toBe("120.00");

    const { data: pend } = await admin.from("financeiro_pendencias").select("id, movimentacao_relacionada, status").eq("academia_id", acad.id).single();
    expect(pend!.movimentacao_relacionada).not.toBeNull();
    // Descartar a pendência (era o mesmo pagamento) não muda o saldo.
    expect((await admin.rpc("financeiro_pendencia_resolver", { p_pendencia_id: pend!.id, p_movimentacao_id: null })).error).toBeNull();
    expect((await admin.rpc("financeiro_pendencia_resolver", { p_pendencia_id: pend!.id, p_movimentacao_id: null })).error?.code).toBe("P0001");
    expect(await saldo(admin, acad)).toBe("120.00");
  });

  it("documento ilegível: descartar a pendência libera o mesmo arquivo para reenvio", async () => {
    const { acad, admin } = await novaAcademia();
    const conteudo = randomUUID();
    const ilegivel = { tipo_documento: "outro", legivel: false, titular_extrato: null, movimentacoes: [] };
    expect(await importar(admin, acad, ilegivel, conteudo)).toMatchObject({ cadastradas: 0, pendencias: 1 });
    // Antes de descartar, o arquivo continua bloqueado.
    expect(await importar(admin, acad, ilegivel, conteudo)).toEqual({ duplicado: true });
    const { data: pend } = await admin.from("financeiro_pendencias").select("id").eq("academia_id", acad.id).eq("status", "aberta").single();
    expect((await admin.rpc("financeiro_pendencia_resolver", { p_pendencia_id: pend!.id, p_movimentacao_id: null })).error).toBeNull();
    // Depois de descartar, o reenvio é lido de novo e cadastra.
    expect(await importar(admin, acad, comprovante([pix()]), conteudo)).toMatchObject({ duplicado: false, cadastradas: 1 });
    expect(await saldo(admin, acad)).toBe("100.00");
    // Documento que gerou lançamento continua bloqueado.
    expect(await importar(admin, acad, comprovante([pix()]), conteudo)).toEqual({ duplicado: true });
  });

  it("documento com lançamento e pendência descartada continua bloqueado", async () => {
    const { acad, admin } = await novaAcademia();
    const conteudo = randomUUID();
    const r = await importar(admin, acad, comprovante([pix(), pix({ valor: null })]), conteudo);
    expect(r).toMatchObject({ cadastradas: 1, pendencias: 1 });
    const { data: pend } = await admin.from("financeiro_pendencias").select("id").eq("academia_id", acad.id).eq("status", "aberta").single();
    expect((await admin.rpc("financeiro_pendencia_resolver", { p_pendencia_id: pend!.id, p_movimentacao_id: null })).error).toBeNull();
    expect(await importar(admin, acad, comprovante([pix()]), conteudo)).toEqual({ duplicado: true });
  });

  it("documento com erro não interrompe o lote; o mesmo arquivo pode ser reenviado depois", async () => {
    const { acad, admin } = ctx;
    const { data: lote } = await admin.rpc("financeiro_importacao_iniciar", { p_academia_id: acad.id });
    const sha = createHash("sha256").update(randomUUID()).digest("hex");
    const { data: doc } = await admin.rpc("financeiro_importacao_documento", { p_importacao_id: lote, p_nome: "a.pdf", p_tipo: "application/pdf", p_tamanho: 10, p_sha256: sha });
    expect((await admin.rpc("financeiro_importacao_falha", { p_documento_id: (doc as { id: string }).id, p_mensagem: "Leitura indisponível." })).error).toBeNull();
    const { data: de_novo } = await admin.rpc("financeiro_importacao_documento", { p_importacao_id: lote, p_nome: "a.pdf", p_tipo: "application/pdf", p_tamanho: 10, p_sha256: sha });
    expect((de_novo as { duplicado: boolean }).duplicado).toBe(false);
    // Caminho fora da pasta do lote é recusado.
    const r = await admin.rpc("financeiro_importacao_processar", { p_documento_id: (de_novo as { id: string }).id, p_caminho: `${acad.id}/outra/x.pdf`, p_leitura: comprovante([pix()]) });
    expect(r.error?.code).toBe("P0001");
  });
});

describe("segurança da importação", () => {
  let acad: AcademiaTeste;
  let admin: SupabaseClient;
  beforeAll(async () => {
    ({ acad, admin } = await novaAcademia());
  });

  it("exige titular configurado", async () => {
    const outra = await criarAcademiaTeste(true);
    const a = (await usuarioEquipe(outra.id, "administrador")).cliente;
    expect((await a.rpc("financeiro_importacao_iniciar", { p_academia_id: outra.id })).error?.code).toBe("P0001");
  });

  it("administrativo, professor, anônimo e outra academia não importam nem leem", async () => {
    const administrativo = (await usuarioEquipe(acad.id, "administrativo")).cliente;
    const professor = (await usuarioEquipe(acad.id, "professor")).cliente;
    const outra = await criarAcademiaTeste(true);
    const adminOutra = (await usuarioEquipe(outra.id, "administrador")).cliente;
    await importar(admin, acad, comprovante([pix({ pagador: "Fulano", recebedor: "Ciclano" })]));
    for (const c of [administrativo, professor, adminOutra]) {
      expect((await c.rpc("financeiro_importacao_iniciar", { p_academia_id: acad.id })).error?.code).toBe("42501");
      expect((await c.rpc("financeiro_configurar_importacao", { p_academia_id: acad.id, p_titulares: ["X Y Z"], p_conta_exclusiva: true })).error?.code).toBe("42501");
      expect((await c.from("financeiro_pendencias").select("id").eq("academia_id", acad.id)).data).toEqual([]);
      expect((await c.from("financeiro_importacao_documentos").select("id").eq("academia_id", acad.id)).data).toEqual([]);
    }
    const anon = anonimo();
    expect((await anon.from("financeiro_pendencias").select("id").limit(1)).data ?? []).toEqual([]);
    expect((await anon.rpc("financeiro_importacao_iniciar", { p_academia_id: acad.id })).error).not.toBeNull();
    // Escrita direta bloqueada.
    expect((await admin.from("financeiro_pendencias").update({ status: "descartada" }).eq("academia_id", acad.id).select()).data ?? []).toEqual([]);
  });

  it("lote de outro usuário não aceita documentos", async () => {
    const outroAdmin = (await usuarioEquipe(acad.id, "administrador")).cliente;
    const { data: lote } = await admin.rpc("financeiro_importacao_iniciar", { p_academia_id: acad.id });
    const r = await outroAdmin.rpc("financeiro_importacao_documento", { p_importacao_id: lote, p_nome: "a.pdf", p_tipo: "application/pdf", p_tamanho: 1, p_sha256: "a".repeat(64) });
    expect(r.error?.code).toBe("P0001");
  });
});

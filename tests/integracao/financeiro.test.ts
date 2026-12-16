import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { anonimo, criarAcademiaTeste, servico, usuarioEquipe, type AcademiaTeste } from "../apoio/supabase";

let academia: AcademiaTeste;
let outra: AcademiaTeste;
let admin: SupabaseClient;
let adminId: string;
let administrativo: SupabaseClient;
let professorPapel: SupabaseClient;
let adminOutra: SupabaseClient;

beforeAll(async () => {
  academia = await criarAcademiaTeste(true);
  outra = await criarAcademiaTeste(true);
  const a = await usuarioEquipe(academia.id, "administrador");
  admin = a.cliente;
  adminId = a.id;
  administrativo = (await usuarioEquipe(academia.id, "administrativo")).cliente;
  professorPapel = (await usuarioEquipe(academia.id, "professor")).cliente;
  adminOutra = (await usuarioEquipe(outra.id, "administrador")).cliente;
});

const hoje = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

function entrada(extra: Record<string, unknown> = {}) {
  return {
    tipo: "entrada",
    nome_pessoa: `Contribuinte ${randomUUID().slice(0, 8)}`,
    valor: "100.00",
    data_movimentacao: "2026-12-01",
    descricao: "Contribuição para compra do tatame",
    forma_pagamento: "pix",
    chave_envio: randomUUID(),
    ...extra,
  };
}

function saida(extra: Record<string, unknown> = {}) {
  return {
    tipo: "saida",
    valor: "50.00",
    data_movimentacao: "2026-12-02",
    descricao: `Despesa ${randomUUID().slice(0, 8)}`,
    forma_pagamento: "cartao",
    chave_envio: randomUUID(),
    ...extra,
  };
}

type Resposta = { status: string; id?: string; saldo?: string | number; mensagem?: string };

async function salvar(
  cliente: SupabaseClient,
  dados: Record<string, unknown>,
  opcoes: { id?: string | null; acad?: string; dup?: boolean; saldo?: boolean } = {},
) {
  const r = await cliente.rpc("financeiro_salvar", {
    p_academia_id: opcoes.acad ?? academia.id,
    p_movimentacao_id: opcoes.id ?? null,
    p_dados: dados,
    p_confirmar_duplicidade: opcoes.dup ?? false,
    p_confirmar_saldo: opcoes.saldo ?? false,
  });
  return { data: r.data as Resposta | null, error: r.error };
}

async function criar(cliente: SupabaseClient, dados: Record<string, unknown>, acad = academia.id) {
  const { data, error } = await salvar(cliente, dados, { acad, dup: true, saldo: true });
  expect(error).toBeNull();
  expect(data?.status).toBe("ok");
  return data!.id!;
}

async function resumo(acad: string, de: string | null = null, ate: string | null = null, cliente = admin) {
  const { data, error } = await cliente.rpc("financeiro_resumo", { p_academia_id: acad, p_de: de, p_ate: ate });
  expect(error).toBeNull();
  return data as Record<string, string | number>;
}

describe("saldo calculado", () => {
  it("contribuições que somam R$ 800,00 resultam em saldo de exatamente R$ 800,00", async () => {
    const acad = await criarAcademiaTeste(true);
    const a = (await usuarioEquipe(acad.id, "administrador")).cliente;
    // Valores com centavos que, em ponto flutuante, não somariam exatamente.
    const valores = ["100.10", "200.20", "99.70", "0.10", "0.20", "249.90", "149.80"];
    for (const [i, v] of valores.entries()) {
      await criar(a, entrada({ valor: v, data_movimentacao: `2026-11-${String(10 + i).padStart(2, "0")}` }), acad.id);
    }
    const r = await resumo(acad.id, null, null, a);
    expect(String(r.saldo)).toBe("800.00");
    expect(r.entradas).toBe("800.00");
    expect(r.saidas).toBe("0.00");
  });

  it("começa em zero: nenhum saldo inicial nem lançamento automático", async () => {
    const acad = await criarAcademiaTeste(true);
    const a = (await usuarioEquipe(acad.id, "administrador")).cliente;
    const r = await resumo(acad.id, null, null, a);
    expect(Number(r.saldo)).toBe(0);
    const { count } = await servico().from("financeiro_movimentacoes").select("id", { count: "exact", head: true }).eq("academia_id", acad.id);
    expect(count).toBe(0);
  });

  it("saídas e cancelamentos recalculam o saldo; resumo do período traz saldo anterior e final", async () => {
    const acad = await criarAcademiaTeste(true);
    const a = (await usuarioEquipe(acad.id, "administrador")).cliente;
    await criar(a, entrada({ valor: "500.00", data_movimentacao: "2026-10-05" }), acad.id);
    const e2 = await criar(a, entrada({ valor: "300.00", data_movimentacao: "2026-11-05" }), acad.id);
    await criar(a, saida({ valor: "120.55", data_movimentacao: "2026-11-20" }), acad.id);
    expect(String((await resumo(acad.id, null, null, a)).saldo)).toBe("679.45");

    const nov = await resumo(acad.id, "2026-11-01", "2026-11-30", a);
    expect(Number(nov.saldo_anterior)).toBe(500);
    expect(Number(nov.entradas)).toBe(300);
    expect(nov.saidas).toBe("120.55");
    expect(String(nov.saldo_final)).toBe("679.45");

    const { error } = await a.rpc("financeiro_cancelar", { p_movimentacao_id: e2, p_motivo: "Lançada em duplicidade" });
    expect(error).toBeNull();
    expect(String((await resumo(acad.id, null, null, a)).saldo)).toBe("379.45");
  });
});

describe("cadastro", () => {
  it("aceita data retroativa e recusa data futura", async () => {
    expect((await salvar(admin, entrada({ data_movimentacao: "2025-03-15" }))).data?.status).toBe("ok");
    const amanha = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
    const { error } = await salvar(admin, entrada({ data_movimentacao: amanha }));
    expect(error?.code).toBe("P0001");
  });

  it("valida valor, nome do contribuinte e forma de pagamento", async () => {
    for (const valor of ["0", "0.00", "-5", "1,50", "abc", "1.234"]) {
      const { error } = await salvar(admin, entrada({ valor }));
      expect(error?.code, valor).toBe("P0001");
    }
    expect((await salvar(admin, entrada({ nome_pessoa: null }))).error?.code).toBe("P0001");
    expect((await salvar(admin, entrada({ forma_pagamento: "cartao" }))).error?.code).toBe("P0001");
    expect((await salvar(admin, saida({ forma_pagamento: "boleto" }))).error?.code).toBe("P0001");
    // Saída sem destinatário é aceita.
    expect((await salvar(admin, saida(), { saldo: true })).data?.status).toBe("ok");
  });

  it("guarda centavos exatos em numeric", async () => {
    const id = await criar(admin, entrada({ valor: "0.01" }));
    const { data } = await servico().from("financeiro_listagem").select("valor").eq("id", id).single();
    expect(data!.valor).toBe("0.01");
  });

  it("o mesmo envio repetido (chave_envio) não cria dois lançamentos", async () => {
    const dados = entrada();
    const a = await salvar(admin, dados);
    const b = await salvar(admin, dados);
    expect(a.data?.status).toBe("ok");
    expect(b.data?.id).toBe(a.data?.id);
    const { count } = await servico()
      .from("financeiro_movimentacoes")
      .select("id", { count: "exact", head: true })
      .eq("chave_envio", dados.chave_envio);
    expect(count).toBe(1);
  });

  it("avisa sobre possível duplicidade sem impedir contribuições legítimas", async () => {
    const nome = `Maria ${randomUUID().slice(0, 6)}`;
    await criar(admin, entrada({ nome_pessoa: nome, valor: "50.00", data_movimentacao: "2026-12-03" }));
    const segunda = entrada({ nome_pessoa: nome.toUpperCase(), valor: "50.00", data_movimentacao: "2026-12-03" });
    const aviso = await salvar(admin, segunda);
    expect(aviso.data?.status).toBe("confirmar_duplicidade");
    const confirmada = await salvar(admin, segunda, { dup: true });
    expect(confirmada.data?.status).toBe("ok");
    // Mesmo valor e data, outra pessoa: sem aviso.
    expect((await salvar(admin, entrada({ valor: "50.00", data_movimentacao: "2026-12-03" }))).data?.status).toBe("ok");
  });

  it("saída acima do saldo pede confirmação", async () => {
    const acad = await criarAcademiaTeste(true);
    const a = (await usuarioEquipe(acad.id, "administrador")).cliente;
    await criar(a, entrada({ valor: "100.00" }), acad.id);
    const dados = saida({ valor: "150.00" });
    const aviso = await salvar(a, dados, { acad: acad.id });
    expect(aviso.data?.status).toBe("confirmar_saldo");
    expect(aviso.data?.saldo).toBe("100.00");
    expect((await salvar(a, dados, { acad: acad.id, saldo: true })).data?.status).toBe("ok");
    expect(String((await resumo(acad.id, null, null, a)).saldo)).toBe("-50.00");
  });
});

describe("edição, cancelamento e histórico", () => {
  it("edição registra dados anteriores e atualizados; tipo não muda", async () => {
    const id = await criar(admin, entrada({ valor: "80.00" }));
    const { data, error } = await salvar(admin, { ...entrada({ valor: "85.50", tipo: "saida" }), descricao: "Contribuição corrigida" }, { id, dup: true });
    expect(error).toBeNull();
    expect(data?.status).toBe("ok");
    const { data: m } = await servico().from("financeiro_movimentacoes").select("tipo, descricao, atualizado_por").eq("id", id).single();
    expect(m).toMatchObject({ tipo: "entrada", descricao: "Contribuição corrigida", atualizado_por: adminId });
    expect((await servico().from("financeiro_listagem").select("valor").eq("id", id).single()).data!.valor).toBe("85.50");

    const { data: hist } = await admin.rpc("financeiro_historico", { p_movimentacao_id: id });
    const edicao = (hist as { acao: string; detalhes: { anterior: { valor: string }; atualizado: { valor: string } } }[]).find(
      (h) => h.acao === "financeiro.movimentacao_editada",
    );
    expect(edicao?.detalhes.anterior.valor).toBe("80.00");
    expect(edicao?.detalhes.atualizado.valor).toBe("85.50");
  });

  it("cancelamento exige motivo, é auditado e bloqueia edições posteriores", async () => {
    const id = await criar(admin, entrada());
    expect((await admin.rpc("financeiro_cancelar", { p_movimentacao_id: id, p_motivo: "  " })).error?.code).toBe("P0001");
    expect((await admin.rpc("financeiro_cancelar", { p_movimentacao_id: id, p_motivo: "Valor devolvido" })).error).toBeNull();
    const { data: m } = await servico().from("financeiro_movimentacoes").select("status, motivo_cancelamento, cancelado_por").eq("id", id).single();
    expect(m).toMatchObject({ status: "cancelado", motivo_cancelamento: "Valor devolvido", cancelado_por: adminId });
    expect((await salvar(admin, entrada(), { id, dup: true })).error?.code).toBe("P0001");
    expect((await admin.rpc("financeiro_cancelar", { p_movimentacao_id: id, p_motivo: "de novo" })).error?.code).toBe("P0001");
    const { data: log } = await servico()
      .from("logs_auditoria")
      .select("acao, usuario_id")
      .eq("entidade_id", id)
      .eq("acao", "financeiro.movimentacao_cancelada");
    expect(log).toHaveLength(1);
    // Continua consultável.
    expect((await admin.from("financeiro_listagem").select("id").eq("id", id)).data).toHaveLength(1);
  });

  it("não há exclusão: tabelas sem DELETE/UPDATE diretos", async () => {
    const id = await criar(admin, entrada());
    await admin.from("financeiro_movimentacoes").delete().eq("id", id);
    await admin.from("financeiro_movimentacoes").update({ valor: 1 }).eq("id", id);
    const ins = await admin.from("financeiro_movimentacoes").insert({ academia_id: academia.id, tipo: "entrada", descricao: "x", valor: 1 });
    expect(ins.error).not.toBeNull();
    const { data } = await servico().from("financeiro_listagem").select("valor").eq("id", id).single();
    expect(data!.valor).toBe("100.00");
  });
});

describe("permissões e isolamento", () => {
  it("só o administrador acessa: administrativo e professor não leem nem registram", async () => {
    await criar(admin, entrada());
    for (const c of [administrativo, professorPapel]) {
      expect((await salvar(c, entrada())).error?.code).toBe("42501");
      expect((await salvar(c, saida())).error?.code).toBe("42501");
      expect((await c.rpc("financeiro_resumo", { p_academia_id: academia.id, p_de: null, p_ate: null })).error?.code).toBe("42501");
      expect((await c.rpc("financeiro_relatorio", { p_academia_id: academia.id, p_de: null, p_ate: hoje(), p_incluir_nomes: true })).error?.code).toBe("42501");
      expect((await c.from("financeiro_listagem").select("id").eq("academia_id", academia.id)).data).toEqual([]);
      expect((await c.from("financeiro_movimentacoes").select("id").eq("academia_id", academia.id)).data).toEqual([]);
    }
  });

  it("anônimo não consulta nem executa nada", async () => {
    const anon = anonimo();
    const lista = await anon.from("financeiro_movimentacoes").select("id").limit(1);
    expect(lista.data ?? []).toEqual([]);
    expect((await anon.rpc("financeiro_resumo", { p_academia_id: academia.id, p_de: null, p_ate: null })).error).not.toBeNull();
    expect((await salvar(anon, entrada())).error).not.toBeNull();
  });

  it("administrador de outra academia não vê nem altera", async () => {
    const id = await criar(admin, entrada());
    expect((await adminOutra.from("financeiro_movimentacoes").select("id").eq("id", id)).data).toEqual([]);
    expect((await salvar(adminOutra, entrada(), { acad: academia.id })).error?.code).toBe("42501");
    expect((await adminOutra.rpc("financeiro_cancelar", { p_movimentacao_id: id, p_motivo: "tentativa" })).error?.code).toBe("42501");
    expect((await adminOutra.rpc("financeiro_historico", { p_movimentacao_id: id })).error?.code).toBe("42501");
    // Editar passando a própria academia com o id de outra: não encontra.
    expect((await salvar(adminOutra, entrada(), { id, acad: outra.id })).error?.code).toBe("P0001");
  });
});

describe("comprovantes", () => {
  const pdf = new Blob([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a])], { type: "application/pdf" });

  async function enviar(cliente: SupabaseClient, caminho: string) {
    return cliente.storage.from("financeiro-comprovantes").upload(caminho, pdf, { contentType: "application/pdf" });
  }

  it("anexa, lista, gera URL temporária e remove logicamente com auditoria", async () => {
    const id = await criar(admin, entrada());
    const caminho = `${academia.id}/${id}/${randomUUID()}.pdf`;
    expect((await enviar(admin, caminho)).error).toBeNull();
    const reg = await admin.rpc("financeiro_registrar_comprovante", {
      p_movimentacao_id: id,
      p_nome: "recibo.pdf",
      p_caminho: caminho,
      p_tipo: "application/pdf",
      p_tamanho: pdf.size,
    });
    expect(reg.error).toBeNull();
    const { data: lista } = await admin.from("financeiro_listagem").select("comprovantes").eq("id", id).single();
    expect(lista!.comprovantes).toBe(1);
    const url = await admin.storage.from("financeiro-comprovantes").createSignedUrl(caminho, 60);
    expect(url.data?.signedUrl).toContain("token=");

    expect((await admin.rpc("financeiro_remover_comprovante", { p_comprovante_id: reg.data })).error).toBeNull();
    const { data: depois } = await admin.from("financeiro_listagem").select("comprovantes").eq("id", id).single();
    expect(depois!.comprovantes).toBe(0);
    const { data: c } = await servico().from("financeiro_comprovantes").select("removido_em, removido_por").eq("id", reg.data).single();
    expect(c!.removido_em).not.toBeNull();
    expect(c!.removido_por).toBe(adminId);
  });

  it("recusa caminho de outra movimentação, tipo de arquivo inválido e acesso de outros perfis", async () => {
    const id = await criar(admin, entrada());
    const outroId = await criar(admin, entrada());
    const caminhoErrado = `${academia.id}/${outroId}/${randomUUID()}.pdf`;
    const r = await admin.rpc("financeiro_registrar_comprovante", {
      p_movimentacao_id: id,
      p_nome: "x.pdf",
      p_caminho: caminhoErrado,
      p_tipo: "application/pdf",
      p_tamanho: 10,
    });
    expect(r.error?.code).toBe("P0001");
    const tipo = await admin.rpc("financeiro_registrar_comprovante", {
      p_movimentacao_id: id,
      p_nome: "x.exe",
      p_caminho: `${academia.id}/${id}/${randomUUID()}.exe`,
      p_tipo: "application/x-msdownload",
      p_tamanho: 10,
    });
    expect(tipo.error).not.toBeNull();
    // Storage: administrativo e outra academia não enviam nem leem.
    expect((await enviar(administrativo, `${academia.id}/${id}/${randomUUID()}.pdf`)).error).not.toBeNull();
    expect((await enviar(adminOutra, `${academia.id}/${id}/${randomUUID()}.pdf`)).error).not.toBeNull();
    const bucket = await servico().storage.getBucket("financeiro-comprovantes");
    expect(bucket.data?.public).toBe(false);
  });
});

describe("prestação de contas", () => {
  it("nomes só quando autorizados; sem observações; registra auditoria", async () => {
    const acad = await criarAcademiaTeste(true);
    const a = (await usuarioEquipe(acad.id, "administrador")).cliente;
    await criar(a, entrada({ nome_pessoa: "João Contribuinte", valor: "200.00", data_movimentacao: "2026-11-02", observacoes: "nota interna" }), acad.id);
    const cancelada = await criar(a, entrada({ valor: "999.00", data_movimentacao: "2026-11-03" }), acad.id);
    await a.rpc("financeiro_cancelar", { p_movimentacao_id: cancelada, p_motivo: "erro de digitação" });
    await criar(a, saida({ valor: "70.00", nome_pessoa: "Loja de tatames", data_movimentacao: "2026-11-04" }), acad.id);

    const sem = await a.rpc("financeiro_relatorio", { p_academia_id: acad.id, p_de: "2026-11-01", p_ate: "2026-11-30", p_incluir_nomes: false });
    expect(sem.error).toBeNull();
    const d = sem.data as { entradas: Record<string, unknown>[]; saidas: Record<string, unknown>[]; resumo: Record<string, string> };
    expect(d.entradas).toHaveLength(1);
    expect(d.entradas[0].nome).toBeNull();
    expect(JSON.stringify(d)).not.toContain("nota interna");
    expect(d.saidas[0].nome).toBe("Loja de tatames");
    expect(d.resumo.saldo_final).toBe("130.00");

    const com = await a.rpc("financeiro_relatorio", { p_academia_id: acad.id, p_de: null, p_ate: hoje(), p_incluir_nomes: true });
    expect((com.data as { entradas: { nome: string }[] }).entradas[0].nome).toBe("João Contribuinte");

    const { count } = await servico()
      .from("logs_auditoria")
      .select("id", { count: "exact", head: true })
      .eq("academia_id", acad.id)
      .eq("acao", "financeiro.prestacao_contas");
    expect(count).toBe(2);
  });
});

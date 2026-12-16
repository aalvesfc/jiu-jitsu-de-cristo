import { randomBytes } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  anonimo,
  cpfAleatorio,
  criarAcademiaTeste,
  dadosAdulto,
  dadosMenor,
  registrarPublico,
  servico,
  sha256,
  usuarioEquipe,
  type AcademiaTeste,
} from "../apoio/supabase";

let academia: AcademiaTeste;
let outra: AcademiaTeste;
let admin: SupabaseClient;
let administrativo: SupabaseClient;
let professor: SupabaseClient;
let adminOutra: SupabaseClient;

beforeAll(async () => {
  academia = await criarAcademiaTeste(true);
  outra = await criarAcademiaTeste(true);
  admin = (await usuarioEquipe(academia.id, "administrador")).cliente;
  administrativo = (await usuarioEquipe(academia.id, "administrativo")).cliente;
  professor = (await usuarioEquipe(academia.id, "professor")).cliente;
  adminOutra = (await usuarioEquipe(outra.id, "administrador")).cliente;
});

async function novoAdulto(extra: Record<string, unknown> = {}) {
  const { data, error } = await registrarPublico(academia.slug, dadosAdulto(extra));
  expect(error).toBeNull();
  return (data as { id: string }).id;
}

describe("acesso anônimo", () => {
  it("não lista, não lê e não altera alunos", async () => {
    const id = await novoAdulto();
    const anon = anonimo();
    for (const tabela of ["alunos", "alunos_listagem", "alunos_saude", "responsaveis", "alunos_aceites", "logs_auditoria"]) {
      const { data, error } = await anon.from(tabela).select("*").limit(1);
      expect(error ?? (data && data.length === 0 ? "vazio" : null), `anon leu ${tabela}`).toBeTruthy();
    }
    const upd = await anon.from("alunos").update({ nome: "Invadido" }).eq("id", id).select();
    expect(upd.error ?? (upd.data?.length === 0 ? "vazio" : null)).toBeTruthy();
    const del = await anon.from("alunos").delete().eq("id", id).select();
    expect(del.error ?? (del.data?.length === 0 ? "vazio" : null)).toBeTruthy();
  });

  it("não executa as funções do cadastro público nem as da equipe", async () => {
    const anon = anonimo();
    const r1 = await anon.rpc("cadastro_publico_registrar", { p_academia_slug: academia.slug, p_dados: dadosAdulto() });
    expect(r1.error).not.toBeNull();
    const r2 = await anon.rpc("responsavel_consultar_link", { p_token_hash: "x" });
    expect(r2.error).not.toBeNull();
    const r3 = await anon.rpc("dashboard_resumo", { p_academia_id: academia.id });
    expect(r3.error).not.toBeNull();
  });
});

describe("cadastro público", () => {
  it("bloqueia quando os documentos obrigatórios não estão aprovados", async () => {
    const semAprovacao = await criarAcademiaTeste(false);
    const { error } = await registrarPublico(semAprovacao.slug, dadosAdulto());
    expect(error?.message).toMatch(/documentos obrigatórios aguardando aprovação/);
    // Somente em desenvolvimento, com a opção explícita, os rascunhos valem.
    const dev = await registrarPublico(semAprovacao.slug, dadosAdulto(), true);
    expect(dev.error).toBeNull();
  });

  it("grava como pendente, sem matrícula, com aceites registrados e sem IP em texto", async () => {
    const id = await novoAdulto();
    const db = servico();
    const { data: aluno } = await db.from("alunos").select("situacao, matricula, canal_cadastro").eq("id", id).single();
    expect(aluno).toMatchObject({ situacao: "pendente", matricula: null, canal_cadastro: "formulario_publico" });
    const { data: aceites } = await db
      .from("alunos_aceites")
      .select("documento_versao_id, decisao, ip_hash, aceito_por_tipo")
      .eq("aluno_id", id);
    expect(aceites!.length).toBeGreaterThanOrEqual(4);
    expect(aceites!.every((a) => a.ip_hash === sha256("127.0.0.1"))).toBe(true);
  });

  it("respeita inscrições fechadas", async () => {
    const fechada = await criarAcademiaTeste(true);
    await servico().from("configuracoes_academia").update({ inscricoes_abertas: false }).eq("academia_id", fechada.id);
    const { error } = await registrarPublico(fechada.slug, dadosAdulto());
    expect(error?.message).toMatch(/inscrições estão encerradas/);
  });

  it("exige responsável para menores", async () => {
    const { error } = await registrarPublico(
      academia.slug,
      dadosMenor({ responsavel: { nome: null, cpf: null, whatsapp: null, email: null, parentesco: null } }),
    );
    expect(error?.message).toMatch(/responsável legal/);
  });
});

describe("aprovação e matrícula", () => {
  it("gera matrícula sequencial no formato SIGLA-000000 e nunca a reaproveita", async () => {
    const a = await novoAdulto();
    const b = await novoAdulto();
    const ra = await administrativo.rpc("aluno_alterar_situacao", { p_aluno_id: a, p_situacao: "ativo" });
    const rb = await administrativo.rpc("aluno_alterar_situacao", { p_aluno_id: b, p_situacao: "ativo" });
    expect(ra.error).toBeNull();
    const ma = (ra.data as { matricula: string }).matricula;
    const mb = (rb.data as { matricula: string }).matricula;
    expect(ma).toMatch(/^TST-\d{6}$/);
    expect(Number(mb.slice(4))).toBe(Number(ma.slice(4)) + 1);

    // Inativar e reativar mantém a mesma matrícula.
    await administrativo.rpc("aluno_alterar_situacao", { p_aluno_id: a, p_situacao: "inativo" });
    const re = await administrativo.rpc("aluno_alterar_situacao", { p_aluno_id: a, p_situacao: "ativo" });
    expect((re.data as { matricula: string }).matricula).toBe(ma);

    // A matrícula não pode ser alterada nem diretamente no banco.
    const muda = await servico().from("alunos").update({ matricula: "TST-999999" }).eq("id", a);
    expect(muda.error).not.toBeNull();
  });

  it("aprovações simultâneas recebem matrículas distintas", async () => {
    const ids = await Promise.all(Array.from({ length: 6 }, () => novoAdulto()));
    const resultados = await Promise.all(
      ids.map((id) => administrativo.rpc("aluno_alterar_situacao", { p_aluno_id: id, p_situacao: "ativo" })),
    );
    const matriculas = resultados.map((r) => (r.data as { matricula: string }).matricula);
    expect(new Set(matriculas).size).toBe(6);
  });

  it("aplica a matriz de transições e exige motivo para rejeitar e suspender", async () => {
    const id = await novoAdulto();
    const semMotivo = await administrativo.rpc("aluno_alterar_situacao", { p_aluno_id: id, p_situacao: "rejeitado" });
    expect(semMotivo.error?.message).toMatch(/motivo/);
    const invalida = await administrativo.rpc("aluno_alterar_situacao", { p_aluno_id: id, p_situacao: "suspenso", p_motivo: "x" });
    expect(invalida.error?.message).toMatch(/não permitida/);
    const ok = await administrativo.rpc("aluno_alterar_situacao", {
      p_aluno_id: id,
      p_situacao: "rejeitado",
      p_motivo: "Dados incompletos",
    });
    expect(ok.error).toBeNull();
  });

  it("professor não aprova (sem permissão)", async () => {
    const id = await novoAdulto();
    const r = await professor.rpc("aluno_alterar_situacao", { p_aluno_id: id, p_situacao: "ativo" });
    expect(r.error).not.toBeNull();
  });
});

describe("duplicidade", () => {
  it("marca suspeita pelo mesmo CPF e bloqueia a aprovação até a análise", async () => {
    const cpf = cpfAleatorio();
    await novoAdulto({ cpf });
    const segundo = await novoAdulto({ cpf });
    const { data } = await servico().from("alunos").select("duplicidade_status, duplicado_de").eq("id", segundo).single();
    expect(data!.duplicidade_status).toBe("suspeita");
    expect(data!.duplicado_de).not.toBeNull();
    const bloqueada = await administrativo.rpc("aluno_alterar_situacao", { p_aluno_id: segundo, p_situacao: "ativo" });
    expect(bloqueada.error?.message).toMatch(/duplicado/);
    const ok = await administrativo.rpc("aluno_alterar_situacao", {
      p_aluno_id: segundo,
      p_situacao: "ativo",
      p_ignorar_duplicidade: true,
    });
    expect(ok.error).toBeNull();
  });
});

describe("menor de idade e autorização do responsável", () => {
  it("só aprova depois da confirmação pelo link, que é de uso único", async () => {
    const { data, error } = await registrarPublico(academia.slug, dadosMenor());
    expect(error).toBeNull();
    const id = (data as { id: string; menor: boolean }).id;
    expect((data as { menor: boolean }).menor).toBe(true);

    const antes = await administrativo.rpc("aluno_alterar_situacao", { p_aluno_id: id, p_situacao: "ativo" });
    expect(antes.error?.message).toMatch(/autorização do responsável/);

    const link = await administrativo.rpc("responsavel_gerar_link", { p_aluno_id: id });
    expect(link.error).toBeNull();
    const token = (link.data as { token: string }).token;
    const hash = sha256(token);

    // O token não é guardado: a equipe não consegue ler token_hash.
    const vaza = await admin.from("autorizacoes_responsavel").select("token_hash").eq("aluno_id", id);
    expect(vaza.error).not.toBeNull();

    const db = servico();
    const consulta = await db.rpc("responsavel_consultar_link", { p_token_hash: hash });
    expect((consulta.data as { status: string }).status).toBe("pendente");

    const aceites = ["termo_participacao", "aviso_privacidade", "autorizacao_menor"];
    const cpfInvalido = await db.rpc("responsavel_confirmar_link", {
      p_token_hash: hash,
      p_nome: "Responsável Teste",
      p_cpf: "111.111.111-11",
      p_aceites: aceites,
      p_uso_imagem: false,
    });
    expect(cpfInvalido.error?.message).toMatch(/CPF válido/);

    const confirma = await db.rpc("responsavel_confirmar_link", {
      p_token_hash: hash,
      p_nome: "Responsável Teste",
      p_cpf: cpfAleatorio(),
      p_aceites: aceites,
      p_uso_imagem: false,
    });
    expect(confirma.error).toBeNull();

    const reuso = await db.rpc("responsavel_confirmar_link", {
      p_token_hash: hash,
      p_nome: "Responsável Teste",
      p_cpf: cpfAleatorio(),
      p_aceites: aceites,
      p_uso_imagem: false,
    });
    expect(reuso.error?.message).toMatch(/inválido, expirado ou já utilizado/);

    const depois = await administrativo.rpc("aluno_alterar_situacao", { p_aluno_id: id, p_situacao: "ativo" });
    expect(depois.error).toBeNull();
  });

  it("token inexistente é recusado", async () => {
    const r = await servico().rpc("responsavel_consultar_link", { p_token_hash: sha256(randomBytes(32).toString("hex")) });
    expect((r.data as { status: string }).status).toBe("invalido");
  });
});

describe("dados de saúde", () => {
  it("ficam visíveis só para quem tem alunos.saude.ver", async () => {
    const id = await novoAdulto();
    const doAdmin = await admin.from("alunos_saude").select("lesao_descricao").eq("aluno_id", id);
    expect(doAdmin.data).toHaveLength(1);
    const doAdministrativo = await administrativo.from("alunos_saude").select("lesao_descricao").eq("aluno_id", id);
    expect(doAdministrativo.data ?? []).toHaveLength(0);
    const emergencia = await administrativo.from("alunos_contatos_emergencia").select("nome").eq("aluno_id", id);
    expect(emergencia.data ?? []).toHaveLength(0);
    // O administrativo continua vendo o cadastro em si.
    const basico = await administrativo.from("alunos").select("nome").eq("id", id);
    expect(basico.data).toHaveLength(1);
  });
});

describe("isolamento entre academias", () => {
  it("a equipe de uma academia não vê nem altera alunos de outra", async () => {
    const id = await novoAdulto();
    const lista = await adminOutra.from("alunos_listagem").select("id").eq("id", id);
    expect(lista.data ?? []).toHaveLength(0);
    const saude = await adminOutra.from("alunos_saude").select("aluno_id").eq("aluno_id", id);
    expect(saude.data ?? []).toHaveLength(0);
    const aprovar = await adminOutra.rpc("aluno_alterar_situacao", { p_aluno_id: id, p_situacao: "ativo" });
    expect(aprovar.error).not.toBeNull();
    // O painel roda com a RLS de quem chama: para outra academia, volta tudo zerado.
    const painel = await adminOutra.rpc("dashboard_resumo", { p_academia_id: academia.id });
    const resumo = painel.data as { indicadores: { total: number }; recentes: unknown[] } | null;
    expect(resumo?.indicadores.total ?? 0).toBe(0);
    expect(resumo?.recentes ?? []).toHaveLength(0);
  });
});

describe("documentos legais", () => {
  it("não aprova versão com marcação provisória e não altera versão aprovada", async () => {
    const { data: doc } = await admin
      .from("documentos_legais")
      .select("id, documentos_legais_versoes(id, status)")
      .eq("academia_id", academia.id)
      .eq("codigo", "termo_participacao")
      .single();
    const nova = await admin.rpc("documento_nova_versao", {
      p_documento_id: doc!.id,
      p_titulo: "Termo",
      p_conteudo: "[TEXTO PROVISÓRIO] rascunho para teste",
    });
    expect(nova.error).toBeNull();
    const aprovar = await admin.rpc("documento_aprovar_versao", { p_versao_id: nova.data as string });
    expect(aprovar.error?.message).toMatch(/provisório/);

    const aprovada = (doc!.documentos_legais_versoes as { id: string; status: string }[]).find((v) => v.status === "aprovado")!;
    const edita = await servico().from("documentos_legais_versoes").update({ conteudo: "alterado depois" }).eq("id", aprovada.id);
    expect(edita.error).not.toBeNull();
  });
});

describe("limite de requisições", () => {
  it("bloqueia depois do máximo na janela", async () => {
    const chave = `teste:${randomBytes(6).toString("hex")}`;
    const db = servico();
    const r = [];
    for (let i = 0; i < 3; i++) r.push((await db.rpc("consumir_limite", { p_chave: chave, p_maximo: 2, p_janela_segundos: 60 })).data);
    expect(r).toEqual([true, true, false]);
  });
});

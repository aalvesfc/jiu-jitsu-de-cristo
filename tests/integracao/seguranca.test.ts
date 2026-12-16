import { beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  anonimo,
  criarAcademiaTeste,
  dadosAdulto,
  registrarPublico,
  servico,
  usuarioEquipe,
  type AcademiaTeste,
} from "../apoio/supabase";

/**
 * Migration 0014: nenhuma tabela aceita escrita direta do papel authenticated;
 * as funções validam permissão, auditam e não deixam elevar privilégios.
 */

let academia: AcademiaTeste;
let outra: AcademiaTeste;
let admin: { id: string; cliente: SupabaseClient };
let administrativo: { id: string; cliente: SupabaseClient };
let professor: { id: string; cliente: SupabaseClient };
let adminOutra: { id: string; cliente: SupabaseClient };
let gestor: { id: string; cliente: SupabaseClient };
let alunoId: string;

const bloqueado = (r: { error: unknown; data: unknown }) =>
  r.error !== null || (Array.isArray(r.data) && r.data.length === 0);

async function idPermissao(codigo: string) {
  const { data } = await servico().from("permissoes").select("id").eq("codigo", codigo).single();
  return data!.id as string;
}

beforeAll(async () => {
  academia = await criarAcademiaTeste(true);
  outra = await criarAcademiaTeste(true);
  admin = await usuarioEquipe(academia.id, "administrador");
  administrativo = await usuarioEquipe(academia.id, "administrativo");
  professor = await usuarioEquipe(academia.id, "professor");
  adminOutra = await usuarioEquipe(outra.id, "administrador");
  // "Gestor": Administrativo que recebeu, por exceção, a gestão de usuários.
  gestor = await usuarioEquipe(academia.id, "administrativo");
  await servico()
    .from("usuarios_permissoes")
    .insert({ usuario_id: gestor.id, academia_id: academia.id, permissao_id: await idPermissao("usuarios.gerenciar"), concedida: true });
  const { data } = await registrarPublico(academia.slug, dadosAdulto());
  alunoId = (data as { id: string }).id;
});

describe("escrita direta bloqueada", () => {
  it("nem o Administrador grava direto nas tabelas revisadas", async () => {
    const c = admin.cliente;
    const { data: faixa } = await servico().from("faixas").select("id").eq("academia_id", academia.id).limit(1).single();
    const { data: versao } = await servico()
      .from("documentos_legais_versoes")
      .select("id, documento_id")
      .eq("academia_id", academia.id)
      .eq("status", "rascunho")
      .limit(1)
      .single();
    const { data: funcao } = await servico().from("funcoes").select("id").eq("codigo", "administrador").single();

    const tentativas = [
      await c.from("alunos_observacoes").insert({ aluno_id: alunoId, academia_id: academia.id, texto: "direto", criado_por: admin.id }).select(),
      await c.from("academias").update({ nome: "Invadida" }).eq("id", academia.id).select(),
      await c.from("configuracoes_academia").update({ inscricoes_abertas: true }).eq("academia_id", academia.id).select(),
      await c.from("faixas").update({ max_graus: 9 }).eq("id", faixa!.id).select(),
      await c.from("documentos_legais_versoes").update({ conteudo: "alterado direto" }).eq("id", versao!.id).select(),
      await c
        .from("documentos_legais_versoes")
        .insert({ documento_id: versao!.documento_id, academia_id: academia.id, versao: 99, titulo: "x", conteudo: "direto", criado_por: admin.id })
        .select(),
      await c.from("perfis").update({ nome: "Direto" }).eq("id", admin.id).select(),
      await c.from("usuarios_funcoes").insert({ usuario_id: professor.id, academia_id: academia.id, funcao_id: funcao!.id }).select(),
      await c.from("usuarios_funcoes").update({ ativo: false }).eq("usuario_id", professor.id).select(),
      await c.from("usuarios_permissoes").delete().eq("usuario_id", gestor.id).select(),
    ];
    tentativas.forEach((r, i) => expect(bloqueado(r), `tentativa ${i} passou`).toBe(true));

    const { data: ac } = await servico().from("academias").select("nome").eq("id", academia.id).single();
    expect(ac!.nome).not.toBe("Invadida");
  });

  it("anônimo não executa nenhuma das novas funções", async () => {
    const anon = anonimo();
    const r = await Promise.all([
      anon.rpc("aluno_observacao_adicionar", { p_aluno_id: alunoId, p_texto: "x" }),
      anon.rpc("configuracoes_salvar_academia", { p_academia_id: academia.id, p_dados: { nome: "x" } }),
      anon.rpc("faixa_salvar", { p_faixa_id: alunoId, p_max_graus: 1, p_ativa: true }),
      anon.rpc("perfil_atualizar_proprio", { p_academia_id: academia.id, p_nome: "xxx", p_telefone: "" }),
    ]);
    r.forEach((x) => expect(x.error).not.toBeNull());
  });
});

describe("observações internas", () => {
  it("quem tem a permissão grava; a auditoria não leva o texto", async () => {
    const texto = "Observação de teste com informação reservada";
    const { data: id, error } = await admin.cliente.rpc("aluno_observacao_adicionar", { p_aluno_id: alunoId, p_texto: texto });
    expect(error).toBeNull();
    const { data: obs } = await servico().from("alunos_observacoes").select("texto, criado_por").eq("id", id as string).single();
    expect(obs).toMatchObject({ texto, criado_por: admin.id });
    const { data: log } = await servico()
      .from("logs_auditoria")
      .select("acao, detalhes")
      .eq("entidade_id", id as string)
      .single();
    expect(log!.acao).toBe("aluno.observacao_adicionada");
    expect(JSON.stringify(log!.detalhes)).not.toContain("reservada");
  });

  it("sem a permissão, ou de outra academia, é recusado", async () => {
    const semPermissao = await professor.cliente.rpc("aluno_observacao_adicionar", { p_aluno_id: alunoId, p_texto: "x" });
    expect(semPermissao.error?.message).toMatch(/permissão/);
    const outraAcademia = await adminOutra.cliente.rpc("aluno_observacao_adicionar", { p_aluno_id: alunoId, p_texto: "x" });
    expect(outraAcademia.error?.message).toMatch(/permissão/);
    const vazia = await admin.cliente.rpc("aluno_observacao_adicionar", { p_aluno_id: alunoId, p_texto: "   " });
    expect(vazia.error?.message).toMatch(/Escreva a observação/);
  });
});

describe("configurações, faixas e documentos", () => {
  it("academia e contato numa só transação, com auditoria", async () => {
    const { error } = await admin.cliente.rpc("configuracoes_salvar_academia", {
      p_academia_id: academia.id,
      p_dados: { nome: "Academia de Teste Renomeada", nome_abreviado: "TESTE", cidade: "Salvador", estado: "ba" },
    });
    expect(error).toBeNull();
    const { data: cfg } = await servico().from("configuracoes_academia").select("cidade, estado").eq("academia_id", academia.id).single();
    expect(cfg).toMatchObject({ cidade: "Salvador", estado: "BA" });
    const negado = await administrativo.cliente.rpc("configuracoes_salvar_academia", {
      p_academia_id: academia.id,
      p_dados: { nome: "Outro nome", nome_abreviado: "X1" },
    });
    expect(negado.error?.message).toMatch(/permissão/);
  });

  it("formulário público guarda só as chaves conhecidas", async () => {
    const { error } = await admin.cliente.rpc("configuracoes_salvar_formulario", {
      p_academia_id: academia.id,
      p_inscricoes_abertas: true,
      p_mensagem_boas_vindas: "Bem-vindo",
      p_mensagem_confirmacao: "Recebemos seu cadastro.",
      p_campos_opcionais: { sexo: false, cpf: true, email: true, endereco: true, peso_altura: true, intruso: true },
    });
    expect(error).toBeNull();
    const { data } = await servico().from("configuracoes_academia").select("campos_opcionais").eq("academia_id", academia.id).single();
    expect(data!.campos_opcionais).toEqual({ sexo: false, cpf: true, email: true, endereco: true, peso_altura: true });
  });

  it("faixa de outra academia não é alterada", async () => {
    const { data: faixa } = await servico().from("faixas").select("id").eq("academia_id", academia.id).limit(1).single();
    expect((await admin.cliente.rpc("faixa_salvar", { p_faixa_id: faixa!.id, p_max_graus: 4, p_ativa: true })).error).toBeNull();
    const r = await adminOutra.cliente.rpc("faixa_salvar", { p_faixa_id: faixa!.id, p_max_graus: 2, p_ativa: false });
    expect(r.error?.message).toMatch(/permissão/);
  });

  it("rascunho é editável; versão aprovada continua imutável", async () => {
    const base = servico().from("documentos_legais_versoes").select("id").eq("academia_id", academia.id);
    const { data: rascunho } = await base.eq("status", "rascunho").limit(1).single();
    const ok = await admin.cliente.rpc("documento_editar_rascunho", {
      p_versao_id: rascunho!.id,
      p_titulo: "Termo editado",
      p_conteudo: "Texto do rascunho editado pela função.",
    });
    expect(ok.error).toBeNull();
    const { data: aprovada } = await servico()
      .from("documentos_legais_versoes")
      .select("id")
      .eq("academia_id", academia.id)
      .eq("status", "aprovado")
      .limit(1)
      .single();
    const r = await admin.cliente.rpc("documento_editar_rascunho", {
      p_versao_id: aprovada!.id,
      p_titulo: "Termo editado",
      p_conteudo: "Tentativa de alterar a versão aprovada.",
    });
    expect(r.error?.message).toMatch(/Somente rascunhos/);
  });

  it("cada um altera só o próprio perfil", async () => {
    const r = await professor.cliente.rpc("perfil_atualizar_proprio", { p_academia_id: academia.id, p_nome: "Professor Renomeado", p_telefone: "" });
    expect(r.error).toBeNull();
    const { data } = await servico().from("perfis").select("nome").eq("id", professor.id).single();
    expect(data!.nome).toBe("Professor Renomeado");
    const fora = await professor.cliente.rpc("perfil_atualizar_proprio", { p_academia_id: outra.id, p_nome: "Fora", p_telefone: "" });
    expect(fora.error).not.toBeNull();
  });
});

describe("acessos sem elevação de privilégio", () => {
  const acesso = (cliente: SupabaseClient, usuario: string, funcoes: string[], extras: string[] = [], revogadas: string[] = []) =>
    cliente.rpc("usuario_definir_acesso", {
      p_academia_id: academia.id,
      p_usuario_id: usuario,
      p_funcoes: funcoes,
      p_extras: extras,
      p_revogadas: revogadas,
      p_ativo: true,
    });

  it("gestor que não é Administrador não concede a função Administrador (nem a si)", async () => {
    expect((await acesso(gestor.cliente, gestor.id, ["administrador"])).error?.message).toMatch(/Somente um Administrador/);
    expect((await acesso(gestor.cliente, professor.id, ["administrador"])).error?.message).toMatch(/Somente um Administrador/);
  });

  it("gestor não concede o que não tem e não mexe no acesso de um Administrador", async () => {
    const extra = await acesso(gestor.cliente, gestor.id, ["administrativo"], ["auditoria.ver"]);
    expect(extra.error?.message).toMatch(/não possui/);
    const saude = await acesso(gestor.cliente, administrativo.id, ["professor"]);
    expect(saude.error?.message).toMatch(/não possui/);
    const sobreAdmin = await acesso(gestor.cliente, admin.id, ["administrativo"]);
    expect(sobreAdmin.error?.message).toMatch(/outro Administrador/);
  });

  it("gestor pode conceder o que ele mesmo tem", async () => {
    expect((await acesso(gestor.cliente, administrativo.id, ["administrativo"], ["alunos.exportar"])).error).toBeNull();
  });

  it("financeiro não é concedido individualmente, nem pelo Administrador", async () => {
    const r = await acesso(admin.cliente, administrativo.id, ["administrativo"], ["financeiro.ver"]);
    expect(r.error?.message).toMatch(/exclusivo do Administrador/);
  });

  it("função ou permissão desconhecida é recusada", async () => {
    expect((await acesso(admin.cliente, administrativo.id, ["superusuario"])).error?.message).toMatch(/Função desconhecida/);
    expect((await acesso(admin.cliente, administrativo.id, ["administrativo"], ["tudo.liberado"])).error?.message).toMatch(/desconhecida/);
  });

  it("o Administrador continua gerindo a equipe normalmente", async () => {
    expect((await acesso(admin.cliente, professor.id, ["administrativo"], [], ["alunos.exportar"])).error).toBeNull();
    const { data } = await servico().from("logs_auditoria").select("acao").eq("entidade_id", professor.id).eq("acao", "usuario.acesso_alterado");
    expect(data!.length).toBeGreaterThan(0);
  });
});

describe("auditoria", () => {
  it("registrar_auditoria só aceita as ações previstas", async () => {
    const forjada = await admin.cliente.rpc("registrar_auditoria", {
      p_academia_id: academia.id,
      p_acao: "financeiro.saldo_zerado",
      p_entidade: "x",
      p_entidade_id: null,
      p_detalhes: {},
    });
    expect(forjada.error?.message).toMatch(/não permitida/);
    const valida = await admin.cliente.rpc("registrar_auditoria", {
      p_academia_id: academia.id,
      p_acao: "alunos.exportacao",
      p_entidade: "alunos",
      p_entidade_id: null,
      p_detalhes: {},
    });
    expect(valida.error).toBeNull();
  });
});

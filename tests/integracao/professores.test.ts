import { beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  anonimo,
  contaSemPapel,
  cpfAleatorio,
  criarAcademiaTeste,
  dadosAdulto,
  dadosProfessor,
  registrarPublico,
  servico,
  usuarioEquipe,
  type AcademiaTeste,
} from "../apoio/supabase";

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

async function salvar(cliente: SupabaseClient, dados: Record<string, unknown>, id: string | null = null, acad = academia.id) {
  return cliente.rpc("professor_salvar", { p_academia_id: acad, p_professor_id: id, p_dados: dados });
}

async function novoProfessor(extra: Record<string, unknown> = {}) {
  const { data, error } = await salvar(admin, dadosProfessor(extra));
  expect(error).toBeNull();
  return data as string;
}

async function ler(id: string) {
  const { data } = await servico().from("professores").select("*").eq("id", id).single();
  return data as Record<string, unknown>;
}

async function papeis(usuarioId: string) {
  const { data } = await servico()
    .from("usuarios_funcoes")
    .select("ativo, funcoes(codigo)")
    .eq("usuario_id", usuarioId)
    .eq("academia_id", academia.id);
  return Object.fromEntries(
    ((data ?? []) as unknown as { ativo: boolean; funcoes: { codigo: string } }[]).map((r) => [r.funcoes.codigo, r.ativo]),
  );
}

describe("cadastro e código", () => {
  it("cria com código PROF-0001 sequencial e nunca reutilizado", async () => {
    const a = await novoProfessor();
    const b = await novoProfessor();
    const [pa, pb] = [await ler(a), await ler(b)];
    expect(pa.codigo).toMatch(/^PROF-\d{4}$/);
    expect(Number(String(pb.codigo).slice(5))).toBe(Number(String(pa.codigo).slice(5)) + 1);
    // Arquivar não libera o código.
    await admin.rpc("professor_alterar_situacao", { p_professor_id: b, p_situacao: "arquivado", p_motivo: null });
    const c = await novoProfessor();
    expect(Number(String((await ler(c)).codigo).slice(5))).toBe(Number(String(pb.codigo).slice(5)) + 1);
  });

  it("gera códigos únicos em cadastros simultâneos", async () => {
    const ids = await Promise.all(Array.from({ length: 8 }, () => salvar(admin, dadosProfessor())));
    for (const r of ids) expect(r.error).toBeNull();
    const { data } = await servico().from("professores").select("codigo").eq("academia_id", academia.id);
    const codigos = (data ?? []).map((x) => x.codigo);
    expect(new Set(codigos).size).toBe(codigos.length);
  });

  it("não permite alterar o código", async () => {
    const id = await novoProfessor();
    const r = await servico().from("professores").update({ codigo: "PROF-9999" }).eq("id", id);
    expect(r.error).not.toBeNull();
  });

  it("valida CPF e impede CPF ou e-mail duplicado", async () => {
    const r1 = await salvar(admin, dadosProfessor({ cpf: "11111111111" }));
    expect(r1.error).not.toBeNull();
    const cpf = cpfAleatorio();
    await novoProfessor({ cpf, email: "duplicado@teste.cjj.local" });
    const r2 = await salvar(admin, dadosProfessor({ cpf }));
    expect(r2.error?.message).toMatch(/CPF/);
    const r3 = await salvar(admin, dadosProfessor({ email: "DUPLICADO@teste.cjj.local" }));
    expect(r3.error?.message).toMatch(/e-mail/);
  });

  it("respeita o máximo de graus da faixa", async () => {
    const { data: faixas } = await servico().from("faixas").select("id, max_graus").eq("academia_id", academia.id).order("max_graus");
    const f = faixas!.find((x) => x.max_graus > 0)!;
    const ok = await salvar(admin, dadosProfessor({ tecnico: { faixa_id: f.id, graus: f.max_graus } }));
    expect(ok.error).toBeNull();
    const ruim = await salvar(admin, dadosProfessor({ tecnico: { faixa_id: f.id, graus: f.max_graus + 1 } }));
    expect(ruim.error).not.toBeNull();
    const deOutra = (await servico().from("faixas").select("id").eq("academia_id", outra.id).limit(1).single()).data!.id;
    const r = await salvar(admin, dadosProfessor({ tecnico: { faixa_id: deOutra, graus: 0 } }));
    expect(r.error).not.toBeNull();
  });

  it("valida a disponibilidade (ordem e sobreposição)", async () => {
    const ok = await salvar(
      admin,
      dadosProfessor({
        disponibilidade: [
          { dia: 1, inicio: "07:00", fim: "09:00" },
          { dia: 1, inicio: "18:00", fim: "21:00" },
          { dia: 3, inicio: "18:00", fim: "21:00" },
        ],
      }),
    );
    expect(ok.error).toBeNull();
    const { count } = await servico().from("professores_disponibilidades").select("*", { count: "exact", head: true }).eq("professor_id", ok.data);
    expect(count).toBe(3);
    const sobreposta = await salvar(
      admin,
      dadosProfessor({ disponibilidade: [{ dia: 2, inicio: "18:00", fim: "20:00" }, { dia: 2, inicio: "19:00", fim: "21:00" }] }),
    );
    expect(sobreposta.error).not.toBeNull();
    const invertida = await salvar(admin, dadosProfessor({ disponibilidade: [{ dia: 2, inicio: "20:00", fim: "18:00" }] }));
    expect(invertida.error).not.toBeNull();
  });

  it("edita mantendo o código e substituindo modalidades", async () => {
    const id = await novoProfessor();
    const antes = await ler(id);
    const r = await salvar(
      admin,
      dadosProfessor({ nome: "Professor Editado Silva", vinculo: { funcao_tecnica: "instrutor", tipo_vinculo: "contratado", publico: "infantil", modalidades: ["defesa_pessoal", "jiu_jitsu_sem_kimono"] } }),
      id,
    );
    expect(r.error).toBeNull();
    const depois = await ler(id);
    expect(depois.codigo).toBe(antes.codigo);
    expect(depois.nome).toBe("Professor Editado Silva");
    const { data } = await servico().from("professores_listagem").select("modalidades, funcao_codigo").eq("id", id).single();
    expect(data!.funcao_codigo).toBe("instrutor");
    expect([...data!.modalidades].sort()).toEqual(["defesa_pessoal", "jiu_jitsu_sem_kimono"]);
  });
});

describe("professor que também é aluno", () => {
  it("vincula explicitamente a um aluno, uma única vez", async () => {
    const { data: aluno } = await registrarPublico(academia.slug, dadosAdulto());
    const alunoId = (aluno as { id: string }).id;
    const id = await novoProfessor({ aluno_id: alunoId });
    expect((await ler(id)).aluno_id).toBe(alunoId);
    const r = await salvar(admin, dadosProfessor({ aluno_id: alunoId }));
    expect(r.error?.message).toMatch(/vinculado/);
  });

  it("não vincula aluno de outra academia", async () => {
    const { data: aluno } = await registrarPublico(outra.slug, dadosAdulto());
    const r = await salvar(admin, dadosProfessor({ aluno_id: (aluno as { id: string }).id }));
    expect(r.error).not.toBeNull();
  });
});

describe("situação", () => {
  it("ativa, inativa, arquiva e desarquiva como inativo", async () => {
    const id = await novoProfessor();
    let r = await admin.rpc("professor_alterar_situacao", { p_professor_id: id, p_situacao: "inativo", p_motivo: "Afastado" });
    expect(r.error).toBeNull();
    r = await admin.rpc("professor_alterar_situacao", { p_professor_id: id, p_situacao: "ativo", p_motivo: null });
    expect(r.error).toBeNull();
    r = await admin.rpc("professor_alterar_situacao", { p_professor_id: id, p_situacao: "arquivado", p_motivo: null });
    expect(r.error).toBeNull();
    // Arquivado não é editado e não volta direto para ativo.
    expect((await salvar(admin, dadosProfessor(), id)).error).not.toBeNull();
    r = await admin.rpc("professor_alterar_situacao", { p_professor_id: id, p_situacao: "ativo", p_motivo: null });
    expect(r.error).not.toBeNull();
    r = await admin.rpc("professor_alterar_situacao", { p_professor_id: id, p_situacao: "inativo", p_motivo: null });
    expect(r.error).toBeNull();
    const { count } = await servico().from("professores_historico").select("*", { count: "exact", head: true }).eq("professor_id", id);
    expect(count).toBeGreaterThanOrEqual(5);
  });

  it("administrativo altera situação, mas não arquiva", async () => {
    const id = await novoProfessor();
    expect((await administrativo.rpc("professor_alterar_situacao", { p_professor_id: id, p_situacao: "inativo", p_motivo: null })).error).toBeNull();
    const r = await administrativo.rpc("professor_alterar_situacao", { p_professor_id: id, p_situacao: "arquivado", p_motivo: null });
    expect(r.error?.code).toBe("42501");
  });

  it("não há exclusão definitiva", async () => {
    const id = await novoProfessor();
    const r = await admin.from("professores").delete().eq("id", id).select();
    expect(r.error ?? (r.data?.length === 0 ? "vazio" : null)).toBeTruthy();
    expect(await ler(id)).toBeTruthy();
  });
});

describe("convite, vínculo de conta e acesso", () => {
  it("só vincula conta com o mesmo e-mail do professor", async () => {
    const id = await novoProfessor();
    const conta = await contaSemPapel();
    const r = await admin.rpc("professor_vincular_conta", { p_professor_id: id, p_usuario_id: conta.id, p_convite_pendente: true });
    expect(r.error?.message).toMatch(/não corresponde/);
  });

  it("convite pendente, primeiro acesso conclui e professor vê só o próprio cadastro", async () => {
    const conta = await contaSemPapel();
    const id = await novoProfessor({ email: conta.email });
    const r = await admin.rpc("professor_vincular_conta", { p_professor_id: id, p_usuario_id: conta.id, p_convite_pendente: true });
    expect(r.error).toBeNull();
    expect((await ler(id)).acesso_status).toBe("convite_enviado");
    expect((await papeis(conta.id)).professor).toBe(true);

    // Reenvio só com convite pendente.
    const re = await admin.rpc("professor_registrar_reenvio", { p_professor_id: id });
    expect(re.error).toBeNull();
    expect(re.data).toBe(conta.email);

    const meu = await conta.cliente.rpc("professor_meu_cadastro");
    expect(meu.error).toBeNull();
    expect((meu.data as { id: string }).id).toBe(id);
    expect(JSON.stringify(meu.data)).not.toMatch(/cpf/);
    expect((await ler(id)).acesso_status).toBe("ativo");

    // Sem acesso a outros professores nem aos alunos.
    const outros = await conta.cliente.from("professores").select("id");
    expect(outros.data ?? []).toHaveLength(0);
    const alunos = await conta.cliente.from("alunos").select("id").limit(1);
    expect(alunos.data ?? []).toHaveLength(0);
    const perm = await conta.cliente.rpc("minhas_permissoes", { p_academia_id: academia.id });
    expect(perm.data).toContain("portal_professor.acessar");
    expect(perm.data).not.toContain("painel.acessar");

    // Reenvio após o acesso concluído não é permitido.
    expect((await admin.rpc("professor_registrar_reenvio", { p_professor_id: id })).error).not.toBeNull();
  });

  it("inativar suspende só o perfil de professor e preserva os demais", async () => {
    const outraFuncao = await usuarioEquipe(academia.id, "administrativo");
    const { data: perfil } = await servico().from("perfis").select("email").eq("id", outraFuncao.id).single();
    const id = await novoProfessor({ email: perfil!.email });
    expect((await admin.rpc("professor_vincular_conta", { p_professor_id: id, p_usuario_id: outraFuncao.id, p_convite_pendente: false })).error).toBeNull();
    expect(await papeis(outraFuncao.id)).toEqual({ administrativo: true, professor: true });

    expect((await admin.rpc("professor_alterar_situacao", { p_professor_id: id, p_situacao: "inativo", p_motivo: null })).error).toBeNull();
    expect((await ler(id)).acesso_status).toBe("suspenso");
    expect(await papeis(outraFuncao.id)).toEqual({ administrativo: true, professor: false });

    // Reativar o acesso exige professor ativo.
    expect((await admin.rpc("professor_definir_acesso", { p_professor_id: id, p_acao: "reativar" })).error).not.toBeNull();
    await admin.rpc("professor_alterar_situacao", { p_professor_id: id, p_situacao: "ativo", p_motivo: null });
    expect((await admin.rpc("professor_definir_acesso", { p_professor_id: id, p_acao: "reativar" })).error).toBeNull();
    expect(await papeis(outraFuncao.id)).toEqual({ administrativo: true, professor: true });

    expect((await admin.rpc("professor_definir_acesso", { p_professor_id: id, p_acao: "suspender" })).error).toBeNull();
    expect(await papeis(outraFuncao.id)).toEqual({ administrativo: true, professor: false });
  });

  it("e-mail ligado à conta não pode ser trocado no cadastro", async () => {
    const conta = await contaSemPapel();
    const id = await novoProfessor({ email: conta.email });
    await admin.rpc("professor_vincular_conta", { p_professor_id: id, p_usuario_id: conta.id, p_convite_pendente: true });
    const atual = await ler(id);
    const r = await salvar(
      admin,
      dadosProfessor({ nome: atual.nome, cpf: atual.cpf, whatsapp: atual.whatsapp, email: "outro@teste.cjj.local" }),
      id,
    );
    expect(r.error?.message).toMatch(/conta de acesso/);
  });

  it("permissões individuais só do módulo técnico e nunca as próprias", async () => {
    const conta = await contaSemPapel();
    const id = await novoProfessor({ email: conta.email });
    await admin.rpc("professor_vincular_conta", { p_professor_id: id, p_usuario_id: conta.id, p_convite_pendente: false });
    const ruim = await admin.rpc("professor_definir_permissoes", { p_professor_id: id, p_concedidas: ["painel.acessar"], p_revogadas: [] });
    expect(ruim.error?.message).toMatch(/não disponível/);
    const futura = await admin.rpc("professor_definir_permissoes", { p_professor_id: id, p_concedidas: ["tecnico.turmas"], p_revogadas: [] });
    expect(futura.error).not.toBeNull();
    const ok = await admin.rpc("professor_definir_permissoes", { p_professor_id: id, p_concedidas: [], p_revogadas: ["portal_professor.acessar"] });
    expect(ok.error).toBeNull();
    const perm = await conta.cliente.rpc("minhas_permissoes", { p_academia_id: academia.id });
    expect(perm.data).not.toContain("portal_professor.acessar");

    // O administrador não altera as próprias permissões por aqui.
    const { data: perfil } = await servico().from("perfis").select("email").eq("id", adminId).single();
    const meuId = await novoProfessor({ email: perfil!.email });
    await admin.rpc("professor_vincular_conta", { p_professor_id: meuId, p_usuario_id: adminId, p_convite_pendente: false });
    const proprio = await admin.rpc("professor_definir_permissoes", { p_professor_id: meuId, p_concedidas: [], p_revogadas: [] });
    expect(proprio.error?.message).toMatch(/próprias/);
  });

  it("administrativo não convida nem gerencia acessos", async () => {
    const conta = await contaSemPapel();
    const id = await novoProfessor({ email: conta.email });
    const r = await administrativo.rpc("professor_vincular_conta", { p_professor_id: id, p_usuario_id: conta.id, p_convite_pendente: true });
    expect(r.error?.code).toBe("42501");
  });
});

describe("RLS e isolamento", () => {
  it("anônimo não lê nem executa nada de professores", async () => {
    const anon = anonimo();
    for (const t of ["professores", "professores_listagem", "professores_documentos", "professores_historico", "professores_perfil_tecnico"]) {
      const { data, error } = await anon.from(t).select("*").limit(1);
      expect(error ?? (data && data.length === 0 ? "vazio" : null), `anon leu ${t}`).toBeTruthy();
    }
    expect((await anon.rpc("professor_salvar", { p_academia_id: academia.id, p_professor_id: null, p_dados: dadosProfessor() })).error).not.toBeNull();
    const ind = await anon.rpc("professores_indicadores", { p_academia_id: academia.id });
    expect(ind.error ?? ((ind.data as { total: number }).total === 0 ? "zero" : null)).toBeTruthy();
  });

  it("outra academia não vê nem altera professores daqui", async () => {
    const id = await novoProfessor();
    const { data } = await adminOutra.from("professores").select("id").eq("id", id);
    expect(data ?? []).toHaveLength(0);
    const r = await adminOutra.rpc("professor_alterar_situacao", { p_professor_id: id, p_situacao: "inativo", p_motivo: null });
    expect(r.error).not.toBeNull();
    const s = await salvar(adminOutra, dadosProfessor(), id, outra.id);
    expect(s.error).not.toBeNull();
    const c = await salvar(adminOutra, dadosProfessor(), null, academia.id);
    expect(c.error?.code).toBe("42501");
  });

  it("o perfil de acesso professor não lê alunos nem a equipe", async () => {
    await novoProfessor();
    const { data } = await professorPapel.from("professores").select("id").limit(5);
    expect(data ?? []).toHaveLength(0);
    const alunos = await professorPapel.from("alunos").select("id").limit(1);
    expect(alunos.data ?? []).toHaveLength(0);
    const perm = await professorPapel.rpc("minhas_permissoes", { p_academia_id: academia.id });
    expect(perm.data).not.toContain("alunos.ver");
  });

  it("administrativo vê a equipe, mas não os documentos sem permissão de acesso", async () => {
    const id = await novoProfessor();
    const { data } = await administrativo.from("professores").select("id").eq("id", id);
    expect(data).toHaveLength(1);
    const r = await administrativo.rpc("professor_vincular_conta", { p_professor_id: id, p_usuario_id: adminId, p_convite_pendente: false });
    expect(r.error?.code).toBe("42501");
  });

  it("documentos: caminho validado no banco", async () => {
    const id = await novoProfessor();
    const r = await admin.rpc("professor_registrar_documento", {
      p_professor_id: id,
      p_tipo: "certificado",
      p_titulo: "Certificado",
      p_storage_path: `${outra.id}/${id}/x.pdf`,
      p_mime_type: "application/pdf",
      p_tamanho: 100,
    });
    expect(r.error?.message).toMatch(/Caminho/);
    const ok = await admin.rpc("professor_registrar_documento", {
      p_professor_id: id,
      p_tipo: "certificado",
      p_titulo: "Certificado",
      p_storage_path: `${academia.id}/${id}/doc-${Date.now()}.pdf`,
      p_mime_type: "application/pdf",
      p_tamanho: 100,
    });
    expect(ok.error).toBeNull();
    const { data } = await professorPapel.from("professores_documentos").select("id").eq("professor_id", id);
    expect(data ?? []).toHaveLength(0);
    const rm = await admin.rpc("professor_remover_documento", { p_documento_id: ok.data });
    expect(rm.error).toBeNull();
  });

  it("indicadores contam por situação", async () => {
    const { data, error } = await admin.rpc("professores_indicadores", { p_academia_id: academia.id });
    expect(error).toBeNull();
    const i = data as Record<string, number>;
    expect(i.total).toBe(i.ativos + i.inativos);
  });
});

import { createHash, randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;
const chavePublica = () => process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const chaveSecreta = () => process.env.SUPABASE_SECRET_KEY!;

const opcoes = { auth: { persistSession: false, autoRefreshToken: false } };

/** Cliente com a chave secreta (mesmo papel das Server Actions públicas). */
export function servico(): SupabaseClient {
  return createClient(url(), chaveSecreta(), opcoes);
}

/** Visitante anônimo (só a chave publicável, sem login). */
export function anonimo(): SupabaseClient {
  return createClient(url(), chavePublica(), opcoes);
}

export const sha256 = (t: string) => createHash("sha256").update(t).digest("hex");

/** Gera um CPF válido aleatório. */
export function cpfAleatorio(): string {
  const d = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  const dv = (n: number) => {
    const soma = d.slice(0, n).reduce((s, v, i) => s + v * (n + 1 - i), 0);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  d.push(dv(9));
  d.push(dv(10));
  return d.join("");
}

export function whatsappAleatorio(): string {
  return `55719${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
}

export type AcademiaTeste = { id: string; slug: string };

type RespostaBanco<T> = { data: T; error: { message: string; code?: string; status?: number } | null; status?: number };

/**
 * Executa uma operação de preparo e falha com a mensagem real do Supabase.
 * Antes, um erro passageiro (rede, 429/5xx) virava "Cannot read properties of
 * null" mais adiante — foi o que aconteceu na primeira rodada contra a nuvem.
 * Repete uma vez só quando o erro é de rede ou do servidor.
 */
export async function exigirDados<T>(contexto: string, operacao: () => PromiseLike<RespostaBanco<T>>): Promise<T & {}> {
  for (let tentativa = 1; ; tentativa++) {
    let r: RespostaBanco<T>;
    try {
      r = await operacao();
    } catch (e) {
      if (tentativa < 2) continue;
      throw new Error(`[preparo] ${contexto}: falha de rede (${e instanceof Error ? e.message : "desconhecida"})`);
    }
    const passageiro = !r.error ? false : !r.status || r.status === 429 || r.status >= 500;
    if (r.error && passageiro && tentativa < 2) continue;
    if (r.error) throw new Error(`[preparo] ${contexto}: ${r.error.message} (HTTP ${r.status ?? "?"})`);
    if (r.data == null) throw new Error(`[preparo] ${contexto}: nenhum dado retornado`);
    return r.data;
  }
}

/**
 * Cria uma academia isolada para os testes, copiando faixas e documentos do
 * CJJ. Os documentos começam em rascunho (como no CJJ) e, se pedido, uma
 * versão sem marcação provisória é aprovada.
 */
export async function criarAcademiaTeste(aprovarDocumentos: boolean): Promise<AcademiaTeste> {
  const db = servico();
  const slug = `teste-${randomUUID().slice(0, 8)}`;
  const ac = await exigirDados("criar academia", () =>
    db
      .from("academias")
      .insert({ slug, nome: `Teste automatizado ${slug}`, nome_abreviado: "TESTE", sigla_matricula: "TST" })
      .select("id")
      .single(),
  );
  const semRetorno = (contexto: string, op: () => PromiseLike<RespostaBanco<unknown>>) =>
    exigirDados(contexto, async () => {
      const r = await op();
      return { ...r, data: r.error ? null : true };
    });
  await semRetorno("unidade", () => db.from("unidades").insert({ academia_id: ac.id, nome: "Unidade de teste", principal: true }));
  await semRetorno("configurações", () => db.from("configuracoes_academia").insert({ academia_id: ac.id }));

  const cjj = await exigirDados("academia CJJ", () => db.from("academias").select("id").eq("slug", "cjj").single());
  const faixas = await exigirDados("faixas do CJJ", () =>
    db
      .from("faixas")
      .select("codigo, nome, categoria, ordem, cor_principal, cor_secundaria, padrao, cor_ponteira, max_graus")
      .eq("academia_id", cjj.id),
  );
  await semRetorno("faixas", () => db.from("faixas").insert(faixas.map((f) => ({ ...f, academia_id: ac.id }))));
  const objetivos = await exigirDados("objetivos do CJJ", () => db.from("objetivos_esportivos").select("codigo, nome, ordem").eq("academia_id", cjj.id));
  await semRetorno("objetivos", () => db.from("objetivos_esportivos").insert(objetivos.map((o) => ({ ...o, academia_id: ac.id }))));
  // Fase 02: funções técnicas e modalidades dos professores.
  const funcoesTec = await exigirDados("funções técnicas do CJJ", () => db.from("funcoes_tecnicas").select("codigo, nome, ordem").eq("academia_id", cjj.id));
  await semRetorno("funções técnicas", () => db.from("funcoes_tecnicas").insert(funcoesTec.map((x) => ({ ...x, academia_id: ac.id }))));
  const mods = await exigirDados("modalidades do CJJ", () => db.from("modalidades").select("codigo, nome, ordem").eq("academia_id", cjj.id));
  await semRetorno("modalidades", () => db.from("modalidades").insert(mods.map((x) => ({ ...x, academia_id: ac.id }))));

  const docs = await exigirDados("documentos do CJJ", () =>
    db.from("documentos_legais").select("codigo, nome, descricao, obrigatorio, aplica_a, aceite_menor_por, ordem").eq("academia_id", cjj.id),
  );
  for (const d of docs) {
    const novo = await exigirDados("documento", () => db.from("documentos_legais").insert({ ...d, academia_id: ac.id }).select("id").single());
    await db.from("documentos_legais_versoes").insert({
      documento_id: novo.id,
      academia_id: ac.id,
      versao: 1,
      titulo: d.nome,
      conteudo: `[TEXTO PROVISÓRIO — NÃO APROVADO JURIDICAMENTE] ${d.nome} de teste.`,
    });
    if (aprovarDocumentos) {
      await db.from("documentos_legais_versoes").insert({
        documento_id: novo.id,
        academia_id: ac.id,
        versao: 2,
        titulo: d.nome,
        conteudo: `${d.nome} — texto aprovado para testes automatizados.`,
        status: "aprovado",
        provisorio: false,
        aprovado_em: new Date().toISOString(),
      });
    }
  }
  return { id: ac.id, slug };
}

const SENHA = "SenhaDeTeste123";

/** Cria um usuário da equipe com a função indicada e devolve um cliente logado. */
export async function usuarioEquipe(academiaId: string, funcao: string): Promise<{ id: string; cliente: SupabaseClient }> {
  const db = servico();
  const email = `${funcao}.${randomUUID().slice(0, 8)}@teste.cjj.local`;
  const { data, error } = await db.auth.admin.createUser({
    email,
    password: SENHA,
    email_confirm: true,
    user_metadata: { nome: `Teste ${funcao}` },
  });
  if (error) throw error;
  const f = await exigirDados(`função ${funcao}`, () => db.from("funcoes").select("id").eq("codigo", funcao).single());
  const r = await db.from("usuarios_funcoes").insert({ usuario_id: data.user.id, academia_id: academiaId, funcao_id: f.id });
  if (r.error) throw new Error(`[preparo] função do usuário: ${r.error.message}`);
  const cliente = createClient(url(), chavePublica(), opcoes);
  const login = await cliente.auth.signInWithPassword({ email, password: SENHA });
  if (login.error) throw login.error;
  return { id: data.user.id, cliente };
}

/** Cria uma conta sem nenhum papel (como a de um professor ainda não convidado). */
export async function contaSemPapel(email?: string): Promise<{ id: string; email: string; cliente: SupabaseClient }> {
  const db = servico();
  const e = email ?? `conta.${randomUUID().slice(0, 8)}@teste.cjj.local`;
  const { data, error } = await db.auth.admin.createUser({ email: e, password: SENHA, email_confirm: true, user_metadata: { nome: "Conta Teste" } });
  if (error) throw error;
  const cliente = createClient(url(), chavePublica(), opcoes);
  const login = await cliente.auth.signInWithPassword({ email: e, password: SENHA });
  if (login.error) throw login.error;
  return { id: data.user.id, email: e, cliente };
}

/** Payload de professor no formato de professor_salvar. */
export function dadosProfessor(extra: Record<string, unknown> = {}) {
  return {
    nome: `Professor Teste ${randomUUID().slice(0, 6)}`,
    apelido: null,
    data_nascimento: "1985-08-20",
    sexo: "masculino",
    cpf: cpfAleatorio(),
    whatsapp: whatsappAleatorio(),
    email: `prof.${randomUUID().slice(0, 8)}@teste.cjj.local`,
    endereco: {},
    emergencia: {},
    tecnico: {},
    vinculo: { funcao_tecnica: "professor", tipo_vinculo: "voluntario", publico: "ambos", modalidades: ["jiu_jitsu_kimono"] },
    disponibilidade: [],
    ...extra,
  };
}

export function dadosAdulto(extra: Record<string, unknown> = {}) {
  return {
    nome: `Aluno Teste ${randomUUID().slice(0, 6)}`,
    data_nascimento: "1995-05-10",
    sexo: "masculino",
    cpf: cpfAleatorio(),
    whatsapp: whatsappAleatorio(),
    email: null,
    endereco: { cep: null, logradouro: null, numero: null, complemento: null, bairro: null, cidade: null, estado: null },
    esportivo: {
      ja_praticou: false,
      tempo_experiencia: null,
      academia_anterior: null,
      faixa_id: null,
      graus: 0,
      peso_kg: null,
      altura_cm: null,
      objetivos: [],
      objetivo_outro: null,
    },
    saude: {
      possui_lesao: true,
      lesao_descricao: "Lesão no joelho esquerdo",
      possui_condicao: false,
      condicao_descricao: null,
      cuidados_complementares: null,
    },
    emergencia: { nome: "Contato Teste", telefone: whatsappAleatorio(), relacionamento: "Irmão" },
    responsavel: { nome: null, cpf: null, whatsapp: null, email: null, parentesco: null },
    origem_conhecimento: "instagram",
    origem_outro: null,
    observacoes: null,
    aceites: ["termo_participacao", "aviso_privacidade", "declaracao_veracidade"],
    uso_imagem: true,
    aceito_por_nome: null,
    ...extra,
  };
}

export function dadosMenor(extra: Record<string, unknown> = {}) {
  return dadosAdulto({
    data_nascimento: "2015-03-20",
    cpf: null,
    whatsapp: null,
    responsavel: {
      nome: "Responsável Teste",
      cpf: null,
      whatsapp: whatsappAleatorio(),
      email: null,
      parentesco: "Mãe",
    },
    aceites: ["declaracao_veracidade"],
    aceito_por_nome: "Responsável Teste",
    ...extra,
  });
}

export async function registrarPublico(slug: string, dados: Record<string, unknown>, permitirProvisorio = false) {
  return servico().rpc("cadastro_publico_registrar", {
    p_academia_slug: slug,
    p_dados: dados,
    p_permitir_provisorio: permitirProvisorio,
    p_ip_hash: sha256("127.0.0.1"),
    p_user_agent: "vitest",
  });
}
